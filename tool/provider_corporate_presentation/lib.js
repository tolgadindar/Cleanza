const fs = require('fs');
const path = require('path');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const ROOT = path.resolve(__dirname, '../../.tool-results/provider-corporate-presentation');
const SHOTS = path.join(ROOT, 'screenshots');
const MANIFEST = path.join(ROOT, 'manifest.json');

async function waitForFlutter(page, ms = 4500) {
  await page.waitForSelector('flutter-view, flt-glass-pane, flt-scene-host', { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(ms);
}

function isLoggedIn(text) {
  return /Ana Sayfa|İlanlar|Aktif İşim|Projem|Çalışma Alanı|Kurumsal|Keşif Talepleri|Görevlerim|Merhaba,|Sıradaki işler|Talepler/i.test(text || '');
}

async function ensureSuperTestLogin(page, base, email, password) {
  const { typeIntoFlutterInput } = require('../phase03_e2e/helpers');
  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await waitForFlutter(page);
  let text = await page.evaluate(() => document.body?.innerText || '');
  if (isLoggedIn(text)) return;

  if (/Cleanza.*Hoş Geldin|Platformu'na Hoş Geldin/i.test(text)) {
    await clickByText(page, /^Giriş Yap$/i);
    await waitForFlutter(page);
    text = await page.evaluate(() => document.body?.innerText || '');
  }
  if (/hizmet almak istiyorum/i.test(text)) {
    await clickByText(page, /hizmet almak istiyorum/i);
    await waitForFlutter(page);
    text = await page.evaluate(() => document.body?.innerText || '');
  }
  if (/Kayıt|Hesabın|Zaten/i.test(text)) {
    const loginLink = page.getByText(/^Giriş Yap$/i);
    if ((await loginLink.count()) > 0) {
      await loginLink.first().click({ force: true });
      await waitForFlutter(page);
    }
  }

  const hasInput = await page.locator('input').count();
  if (hasInput > 0) {
    const emailInput = page.locator('input[aria-label*="posta"], input[type="text"], input[type="email"]').first();
    const passInput = page.locator('input[type="password"]').first();
    await typeIntoFlutterInput(page, emailInput, email);
    await typeIntoFlutterInput(page, passInput, password);
    const submit = page.locator('flt-semantics[role="button"]').filter({ hasText: /GİRİŞ YAP/i });
    if ((await submit.count()) > 0) await submit.first().click({ force: true });
    else await page.getByText(/GİRİŞ YAP/i).first().click({ force: true });
    await page.waitForFunction(
      () => {
        const t = document.body?.innerText || '';
        if (/MÜŞTERİ GİRİŞİ|USTA GİRİŞİ|GİRİŞ YAP|E-posta adresi gerekli|Şifre gerekli/i.test(t)) return false;
        return /Ana Sayfa|İlanlar|Aktif İşim|Projem|Çalışma Alanı|Merhaba,|Sıradaki işler/i.test(t);
      },
      { timeout: 90000 },
    );
    await waitForFlutter(page);
  }

  text = await page.evaluate(() => document.body?.innerText || '');
  if (!isLoggedIn(text) && text.trim().length < 30) {
    throw new Error(`Login did not reach home shell. Snippet: ${text.slice(0, 120)}`);
  }
}

async function readUiText(page) {
  const semantics = await page.locator('flt-semantics').allTextContents().catch(() => []);
  const joined = semantics.join(' ').replace(/\s+/g, ' ').trim();
  if (joined.length > 20) return joined;
  return page.evaluate(() => document.body?.innerText || '');
}

function screenshotLooksBlank(filePath) {
  try {
    const stat = fs.statSync(filePath);
    return stat.size < 15000;
  } catch (_) {
    return true;
  }
}

function analyzeBody(text, slide, shotPath) {
  const issues = [];
  let result = 'PASS';
  if (slide.action === 'blocked') {
    return { result: 'BLOCKED', issues: [slide.actionParams?.blocker || 'Screen unreachable in sandbox.'] };
  }
  const blankShot = shotPath && screenshotLooksBlank(shotPath);
  if (blankShot || !text || text.trim().length < 15) {
    issues.push(blankShot ? 'Screenshot appears blank (Flutter canvas not rendered).' : 'Screen appears blank or nearly empty.');
    result = 'BLOCKED';
  } else if (/erişim reddedildi|yetkiniz yok|hesap.*pasif|access denied|account inactive/i.test(text)) {
    result = 'PASS';
  } else if (/bulunamadı|not found/i.test(text) && !/açık ilan bulunmuyor/i.test(text)) {
    issues.push('Not-found messaging shown.');
    result = 'ISSUE';
  }
  if (/NoSuchMethodError|permission-denied|firebase_auth\/|stack trace|null check operator/i.test(text)) {
    issues.push('Raw technical error text visible on screen.');
    result = 'ISSUE';
  }
  if (/testRunId|supertest:|activeSuperTestRunId/i.test(text)) {
    issues.push('Internal sandbox identifiers visible to end user.');
    if (result === 'PASS') result = 'ISSUE';
  }
  if (/\b(Submit|Cancel|Dashboard|Settings|Loading)\b/.test(text) && !/Çıkış Yap/i.test(text)) {
    issues.push('English UI copy detected.');
    if (result === 'PASS') result = 'ISSUE';
  }
  return { result, issues };
}

async function clickByText(page, pattern) {
  const selectors = [
    page.locator('flt-semantics[role="button"]').filter({ hasText: pattern }),
    page.locator('flt-semantics[role="tab"]').filter({ hasText: pattern }),
    page.getByText(pattern),
  ];
  for (const loc of selectors) {
    if ((await loc.count()) > 0) {
      await loc.first().click({ force: true });
      await page.waitForTimeout(2800);
      return true;
    }
  }
  return false;
}

async function clickTab(page, pattern) {
  return clickByText(page, pattern);
}

async function clickIcon(page, pattern) {
  const btn = page.locator('flt-semantics[role="button"]').filter({ hasText: pattern });
  if ((await btn.count()) > 0) {
    await btn.first().click({ force: true });
    await page.waitForTimeout(2800);
    return true;
  }
  return clickByText(page, pattern);
}

async function gotoRoute(page, base, route) {
  const url = route.startsWith('http') ? route : `${base}${route.replace('/#', '/#')}`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await waitForFlutter(page);
}

async function navigateSlide(page, base, slide, homeRoute) {
  if (slide.action === 'blocked') {
    return { navigated: false, blocker: slide.actionParams?.blocker };
  }
  const params = slide.actionParams || {};
  try {
    switch (slide.action) {
      case 'goto':
        await gotoRoute(page, base, params.route || slide.route);
        return { navigated: true };
      case 'tab':
        await gotoRoute(page, base, homeRoute);
        if (!(await clickTab(page, params.label))) {
          return { navigated: false, blocker: `Tab not found: ${params.label}` };
        }
        return { navigated: true };
      case 'click':
        await gotoRoute(page, base, homeRoute);
        if (!(await clickByText(page, params.text))) {
          return { navigated: false, blocker: `Button not found: ${params.text}` };
        }
        return { navigated: true };
      case 'back_then_click':
        await gotoRoute(page, base, homeRoute);
        await clickByText(page, params.text);
        return { navigated: true };
      case 'icon':
        await gotoRoute(page, base, homeRoute);
        if (!(await clickIcon(page, params.label))) {
          return { navigated: false, blocker: `Icon not found: ${params.label}` };
        }
        return { navigated: true };
      case 'profile_item':
        await gotoRoute(page, base, homeRoute);
        await clickTab(page, /Profil/i);
        await page.mouse.wheel(0, 400);
        await page.waitForTimeout(800);
        if (!(await clickByText(page, params.text))) {
          return { navigated: false, blocker: `Profile item not found: ${params.text}` };
        }
        return { navigated: true };
      case 'noop':
        return { navigated: true };
      default:
        await gotoRoute(page, base, slide.route.startsWith('(/') ? homeRoute : slide.route);
        return { navigated: true };
    }
  } catch (e) {
    return { navigated: false, blocker: String(e.message || e).slice(0, 180) };
  }
}

async function screenshotBlocked(blockedPage, slide, shotPath) {
  const blocker = slide.actionParams?.blocker || 'Unreachable in sandbox.';
  await blockedPage.setContent(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{margin:0;font-family:Segoe UI,sans-serif;background:#1a2118;color:#f5f0e6;padding:48px}
    h1{color:#c44;font-size:2rem;margin:0 0 12px} h2{color:#d4a017;margin:0 0 24px}
    .box{border:2px dashed #a33;border-radius:12px;padding:24px;background:#2a3326}
    dt{color:#9aa193;margin-top:16px} dd{margin:4px 0 0}
  </style></head><body>
    <h1>BLOCKED</h1>
    <h2>${slide.screenTitle}</h2>
    <div class="box">
      <dl>
        <dt>Role</dt><dd>${slide.role}</dd>
        <dt>Route</dt><dd>${slide.route}</dd>
        <dt>Blocker</dt><dd>${blocker}</dd>
      </dl>
    </div>
  </body></html>`);
  await blockedPage.screenshot({ path: shotPath, fullPage: true });
}

function deriveActual(text, slide, nav) {
  if (slide.action === 'blocked' || !nav.navigated) {
    return nav.blocker || slide.actionParams?.blocker || 'Screen unreachable.';
  }
  const snippet = (text || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  return snippet || 'Captured with readable UI.';
}

function generateHtml(manifest) {
  const steps = manifest.steps;
  const roles = [];
  const roleOrder = [];
  for (const s of steps) {
    if (!roles.find((r) => r.key === s.roleKey)) {
      roles.push({ key: s.roleKey, label: s.role });
      roleOrder.push(s.roleKey);
    }
  }
  const roleNav = roles.map((r) => `<option value="${r.key}">${r.label}</option>`).join('');
  const stepsJson = JSON.stringify(steps);
  const roleLabelsJson = JSON.stringify(Object.fromEntries(roles.map((r) => [r.key, r.label])));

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
    h1 { margin:0; font-size:1.1rem; flex:1; min-width:200px; }
    select, button { background:var(--panel); color:var(--text); border:1px solid #4a5748; border-radius:8px; padding:8px 12px; font-size:14px; }
    button { cursor:pointer; min-width:110px; }
    button:disabled { opacity:.45; cursor:not-allowed; }
    button:hover:not(:disabled) { border-color:var(--accent); }
    main { display:grid; grid-template-columns:1fr 400px; gap:20px; padding:20px; max-width:1500px; margin:0 auto; }
    .shot-wrap { background:var(--panel); border-radius:12px; padding:12px; border:1px solid #3f4d3d; min-height:320px; }
    .shot-wrap img { width:100%; border-radius:8px; display:block; }
    .meta { background:var(--panel); border-radius:12px; padding:16px; border:1px solid #3f4d3d; }
    .badge { display:inline-block; padding:4px 10px; border-radius:999px; font-size:.75rem; font-weight:700; letter-spacing:.04em; }
    .badge.PASS { background:var(--pass); color:#fff; }
    .badge.ISSUE { background:var(--issue); color:#111; }
    .badge.BLOCKED { background:var(--blocked); color:#fff; }
    dl { margin:12px 0 0; }
    dt { color:var(--muted); font-size:.8rem; margin-top:10px; }
    dd { margin:4px 0 0; line-height:1.45; word-break:break-word; }
    ul.defects { margin:8px 0 0 18px; color:#f0c987; }
    .nav { display:flex; gap:8px; margin-top:16px; }
    #stepCounter { font-weight:600; color:var(--accent); }
    footer { text-align:center; padding:12px; color:var(--muted); font-size:.8rem; }
    @media (max-width:960px) { main { grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <header>
    <h1>Cleanza — Provider & Corporate Role Presentation</h1>
    <label>Role <select id="roleFilter">${roleNav}</select></label>
    <span id="stepCounter">Step 1 / 1</span>
  </header>
  <main>
    <section class="shot-wrap"><img id="screenshot" alt="Screen capture" /></section>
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
  <footer>Sandbox / Super Test only — ${steps.length} slides across ${roles.length} roles</footer>
  <script>
    const STEPS = ${stepsJson};
    const ROLE_LABELS = ${roleLabelsJson};
    const roleIndices = {};
    for (let i = 0; i < STEPS.length; i++) {
      const k = STEPS[i].roleKey;
      if (!roleIndices[k]) roleIndices[k] = [];
      roleIndices[k].push(i);
    }
    let roleKey = STEPS.length ? STEPS[0].roleKey : '';
    let idx = 0;
    const $ = (id) => document.getElementById(id);
    function currentList() { return roleIndices[roleKey] || []; }
    function render() {
      const list = currentList();
      if (!list.length) return;
      if (idx >= list.length) idx = list.length - 1;
      if (idx < 0) idx = 0;
      const s = STEPS[list[idx]];
      $('screenshot').src = s.screenshot + '?v=' + encodeURIComponent(s.capturedAt || '');
      $('resultBadge').textContent = s.result;
      $('resultBadge').className = 'badge ' + s.result;
      $('stepNum').textContent = s.roleStep + ' (global ' + (list[idx] + 1) + ')';
      $('roleName').textContent = s.role;
      $('screenTitle').textContent = s.screenTitle;
      $('routePath').textContent = s.route;
      $('description').textContent = s.description;
      $('expected').textContent = s.expectedBehavior;
      $('actual').textContent = s.actualBehavior;
      $('defects').innerHTML = (s.defects && s.defects.length)
        ? s.defects.map((d) => '<li>' + d + '</li>').join('')
        : '<li>None</li>';
      $('stepCounter').textContent = 'Step ' + (idx + 1) + ' / ' + list.length;
      $('prevBtn').disabled = idx <= 0;
      $('nextBtn').disabled = idx >= list.length - 1;
      if ($('roleFilter').value !== roleKey) $('roleFilter').value = roleKey;
    }
    $('roleFilter').addEventListener('change', (e) => {
      roleKey = e.target.value;
      idx = 0;
      render();
    });
    $('prevBtn').addEventListener('click', () => { idx--; render(); });
    $('nextBtn').addEventListener('click', () => { idx++; render(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' && !$('nextBtn').disabled) { idx++; render(); }
      if (e.key === 'ArrowLeft' && !$('prevBtn').disabled) { idx--; render(); }
    });
    if (STEPS.length) {
      roleKey = '${roleOrder[0] || 'standard-provider'}';
      $('roleFilter').value = roleKey;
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
    `Total slides: ${manifest.steps.length}`,
    '',
    '| Role | Step | Screen | Route | Result | Defects |',
    '|------|------|--------|-------|--------|---------|',
  ];
  for (const s of manifest.steps) {
    const defects = (s.defects || []).join('; ') || '—';
    lines.push(`| ${s.role} | ${s.roleStep} | ${s.screenTitle} | ${s.route} | ${s.result} | ${defects} |`);
  }
  lines.push('');
  fs.writeFileSync(path.join(ROOT, 'ISSUE_REGISTER.md'), lines.join('\n'));
}

module.exports = {
  ROOT,
  SHOTS,
  MANIFEST,
  analyzeBody,
  navigateSlide,
  screenshotBlocked,
  deriveActual,
  generateHtml,
  generateIssueRegister,
  gotoRoute,
  clickByText,
  ensureSuperTestLogin,
  waitForFlutter,
  readUiText,
  screenshotLooksBlank,
};
