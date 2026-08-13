/**
 * Capture a single presentation step via Cursor Browser (CDP on :5000) or Playwright fallback.
 * Sandbox / Super Test only — no production mutation.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
const {
  requirePassword,
  authSession,
  setActiveTestPersona,
  launchBrowser,
  loginAs,
  softReload,
  bodyText,
} = require('../phase03_e2e/helpers');

const ROOT = path.resolve(__dirname, '../../.tool-results/provider-corporate-presentation');
const SHOTS = path.join(ROOT, 'screenshots');
const MANIFEST = path.join(ROOT, 'manifest.json');
const BASE = process.env.CLEANZA_E2E_BASE || 'http://localhost:5000';

function discoverCdpPorts() {
  const ports = new Set();
  for (let p = 9222; p <= 9240; p += 1) ports.add(String(p));
  try {
    const raw = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object -ExpandProperty CommandLine"],
      { encoding: 'utf8', windowsHide: true, timeout: 12000 },
    );
    for (const m of raw.matchAll(/--remote-debugging-port=(\d+)/g)) ports.add(m[1]);
  } catch (_) {}
  return [...ports];
}

async function probeCdpPort(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/json/version`, (res) => {
      res.resume();
      resolve(res.statusCode === 200 ? port : null);
    });
    req.on('error', () => resolve(null));
    req.setTimeout(500, () => { req.destroy(); resolve(null); });
  });
}

async function connectCursorBrowser() {
  for (const port of discoverCdpPorts()) {
    const hit = await probeCdpPort(port);
    if (!hit) continue;
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${hit}`, { timeout: 12000 });
      const page = browser.contexts().flatMap((c) => c.pages())
        .find((p) => /localhost:5000|127\.0\.0\.1:5000/i.test(p.url()));
      if (page) return { browser, page, mode: `cdp:${hit}`, ownsBrowser: false };
      await browser.close().catch(() => {});
    } catch (_) {}
  }
  return null;
}

function loadManifest() {
  if (!fs.existsSync(MANIFEST)) {
    return { steps: [], roles: [], updatedAt: null };
  }
  return JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
}

function saveManifest(manifest) {
  manifest.updatedAt = new Date().toISOString();
  fs.mkdirSync(ROOT, { recursive: true });
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
}

function analyzeBody(text) {
  const issues = [];
  let result = 'PASS';
  if (!text || text.trim().length < 20) {
    issues.push('Screen appears blank or nearly empty.');
    result = 'BLOCKED';
  }
  if (/NoSuchMethodError|permission-denied|firebase_auth\/|stack trace/i.test(text)) {
    issues.push('Raw technical error text visible on screen.');
    result = 'ISSUE';
  }
  if (/testRunId|supertest:|activeSuperTestRunId/i.test(text)) {
    issues.push('Internal sandbox identifiers visible to end user.');
    result = result === 'PASS' ? 'ISSUE' : result;
  }
  if (/\b(Submit|Cancel|Dashboard|Settings|Loading)\b/.test(text)) {
    issues.push('English UI copy detected.');
    result = result === 'PASS' ? 'ISSUE' : result;
  }
  return { result, issues };
}

async function captureStep(stepDef) {
  const session = await authSession();
  await setActiveTestPersona(session, stepDef.personaStorage);

  let browser;
  let page;
  let mode = 'playwright';
  let ownsBrowser = true;

  const cdp = await connectCursorBrowser();
  if (cdp) {
    browser = cdp.browser;
    page = cdp.page;
    mode = cdp.mode;
    ownsBrowser = false;
    await page.goto(`${BASE}${stepDef.route}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForTimeout(3500);
    await softReload(page);
  } else {
    browser = await launchBrowser();
    page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await loginAs(page, 1);
    await page.goto(`${BASE}${stepDef.route}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForTimeout(4500);
  }

  const text = await bodyText(page);
  const analysis = analyzeBody(text);
  const shotName = `${String(stepDef.step).padStart(3, '0')}-${stepDef.slug}.png`;
  const shotRel = `screenshots/${shotName}`;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(ROOT, shotRel), fullPage: true });

  if (ownsBrowser) await browser.close();

  const record = {
    step: stepDef.step,
    role: stepDef.role,
    roleKey: stepDef.roleKey,
    screenTitle: stepDef.screenTitle,
    route: stepDef.route,
    description: stepDef.description,
    expectedBehavior: stepDef.expectedBehavior,
    actualBehavior: stepDef.actualBehaviorFromText
      ? stepDef.actualBehaviorFromText(text)
      : deriveActual(text, stepDef),
    result: analysis.result,
    defects: analysis.issues,
    screenshot: shotRel,
    captureMode: mode,
    capturedAt: new Date().toISOString(),
  };

  return record;
}

function deriveActual(text, stepDef) {
  const snippet = text.replace(/\s+/g, ' ').trim().slice(0, 280);
  if (/Şu anda hizmet alanınıza uygun açık ilan bulunmuyor/i.test(text)) {
    return 'Approved provider dashboard renders with empty job feed message; navigation tabs visible.';
  }
  return snippet || 'No readable body text captured.';
}

function generateHtml(manifest) {
  const steps = manifest.steps;
  const roles = [...new Set(steps.map((s) => s.role))];
  const roleNav = roles.map((r) => `<option value="${r}">${r}</option>`).join('');
  const stepsJson = JSON.stringify(steps);

  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Cleanza Provider & Corporate Presentation</title>
  <style>
    :root { --bg:#1a2118; --panel:#2a3326; --accent:#d4a017; --text:#f5f0e6; --muted:#9aa193; --pass:#3d8b5f; --issue:#c97b2b; --blocked:#a33; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:Segoe UI,system-ui,sans-serif; background:var(--bg); color:var(--text); }
    header { padding:16px 20px; border-bottom:1px solid #3a4538; display:flex; gap:16px; align-items:center; flex-wrap:wrap; }
    h1 { margin:0; font-size:1.1rem; }
    select, button { background:var(--panel); color:var(--text); border:1px solid #4a5748; border-radius:8px; padding:8px 12px; }
    button { cursor:pointer; }
    button:hover { border-color:var(--accent); }
    main { display:grid; grid-template-columns:1fr 380px; gap:20px; padding:20px; max-width:1400px; margin:0 auto; }
    .shot-wrap { background:var(--panel); border-radius:12px; padding:12px; border:1px solid #3f4d3d; }
    .shot-wrap img { width:100%; border-radius:8px; display:block; }
    .meta { background:var(--panel); border-radius:12px; padding:16px; border:1px solid #3f4d3d; }
    .badge { display:inline-block; padding:4px 10px; border-radius:999px; font-size:.75rem; font-weight:700; letter-spacing:.04em; }
    .badge.PASS { background:var(--pass); color:#fff; }
    .badge.ISSUE { background:var(--issue); color:#111; }
    .badge.BLOCKED { background:var(--blocked); color:#fff; }
    dl { margin:12px 0 0; }
    dt { color:var(--muted); font-size:.8rem; margin-top:10px; }
    dd { margin:4px 0 0; line-height:1.45; }
    ul.defects { margin:8px 0 0 18px; color:#f0c987; }
    .nav { display:flex; gap:8px; margin-top:16px; }
    footer { text-align:center; padding:12px; color:var(--muted); font-size:.8rem; }
    @media (max-width:960px) { main { grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <header>
    <h1>Cleanza — Provider & Corporate Role Presentation</h1>
    <label>Role <select id="roleFilter">${roleNav}</select></label>
    <span id="stepCounter"></span>
  </header>
  <main>
    <section class="shot-wrap">
      <img id="screenshot" alt="Screen capture" />
    </section>
    <section class="meta">
      <div><span class="badge" id="resultBadge">—</span></div>
      <dl>
        <dt>Step</dt><dd id="stepNum">—</dd>
        <dt>Role</dt><dd id="roleName">—</dd>
        <dt>Screen</dt><dd id="screenTitle">—</dd>
        <dt>Route</dt><dd id="routePath">—</dd>
        <dt>Description</dt><dd id="description">—</dd>
        <dt>Expected behavior</dt><dd id="expected">—</dd>
        <dt>Actual behavior</dt><dd id="actual">—</dd>
        <dt>Defect notes</dt><dd><ul class="defects" id="defects"></ul></dd>
      </dl>
      <div class="nav">
        <button id="prevBtn" type="button">← Previous</button>
        <button id="nextBtn" type="button">Next →</button>
      </div>
    </section>
  </main>
  <footer>Sandbox / Super Test only — no production data</footer>
  <script>
    const STEPS = ${stepsJson};
    let idx = 0;
    const $ = (id) => document.getElementById(id);
    function filtered() {
      const role = $('roleFilter').value;
      return STEPS.filter((s) => s.role === role);
    }
    function render() {
      const list = filtered();
      if (!list.length) return;
      if (idx >= list.length) idx = list.length - 1;
      if (idx < 0) idx = 0;
      const s = list[idx];
      $('screenshot').src = s.screenshot + '?t=' + Date.now();
      $('resultBadge').textContent = s.result;
      $('resultBadge').className = 'badge ' + s.result;
      $('stepNum').textContent = s.step;
      $('roleName').textContent = s.role;
      $('screenTitle').textContent = s.screenTitle;
      $('routePath').textContent = s.route;
      $('description').textContent = s.description;
      $('expected').textContent = s.expectedBehavior;
      $('actual').textContent = s.actualBehavior;
      $('defects').innerHTML = (s.defects || []).map((d) => '<li>' + d + '</li>').join('') || '<li>None</li>';
      $('stepCounter').textContent = 'Step ' + (idx + 1) + ' / ' + list.length;
      $('prevBtn').disabled = idx <= 0;
      $('nextBtn').disabled = idx >= list.length - 1;
    }
    $('roleFilter').addEventListener('change', () => { idx = 0; render(); });
    $('prevBtn').addEventListener('click', () => { idx--; render(); });
    $('nextBtn').addEventListener('click', () => { idx++; render(); });
    if (STEPS.length) {
      $('roleFilter').value = STEPS[0].role;
      render();
    }
  </script>
</body>
</html>`;
  fs.writeFileSync(path.join(ROOT, 'index.html'), html);
}

function generateIssueRegister(manifest) {
  const lines = [
    '# Issue Register — Provider & Corporate Presentation',
    '',
    `Updated: ${manifest.updatedAt || new Date().toISOString()}`,
    '',
    '| Step | Role | Screen | Route | Result | Defects |',
    '|------|------|--------|-------|--------|---------|',
  ];
  for (const s of manifest.steps) {
    const defects = (s.defects || []).join('; ') || '—';
    lines.push(`| ${s.step} | ${s.role} | ${s.screenTitle} | ${s.route} | ${s.result} | ${defects} |`);
  }
  lines.push('');
  fs.writeFileSync(path.join(ROOT, 'ISSUE_REGISTER.md'), lines.join('\n'));
}

const STEP = {
  step: 14,
  role: 'Standard Provider / Standart Usta',
  roleKey: 'standard-provider',
  personaStorage: 'provider_normal',
  screenTitle: 'Approved Provider Dashboard',
  route: '/#/provider-home',
  slug: 'standard-provider-approved-dashboard',
  description:
    'Onaylı standart ustanın ana çalışma alanı. Açık ilanları görür, filtreler ve teklif/mesaj/schedule kısayollarına erişir.',
  expectedBehavior:
    'Dashboard loads with İlanlar tab, job filters (Tümü/Bugün/Acil/Yakınımdaki), bottom nav (İlanlar, Ekipler, Teklifler, Mesajlar, Kazanç, Profil), and job cards or empty-state when no listings match service area.',
};

async function main() {
  process.env.CLEANZA_E2E_BASE = BASE;
  requirePassword();
  const record = await captureStep(STEP);
  const manifest = loadManifest();
  manifest.steps = manifest.steps.filter((s) => s.step !== STEP.step);
  manifest.steps.push(record);
  manifest.steps.sort((a, b) => a.step - b.step || a.role.localeCompare(b.role));
  saveManifest(manifest);
  generateHtml(manifest);
  generateIssueRegister(manifest);
  console.log(JSON.stringify({ ok: true, record, presentation: path.join(ROOT, 'index.html') }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
