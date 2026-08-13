/**
 * Capture presentation via real Chrome (CDP) — Flutter web does not render in headless Playwright.
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
const { setActiveTestPersona, authSession, softReload } = require('../phase03_e2e/helpers');
const { bootstrapAppCheck, closeTokenServer } = require('./bootstrap_playwright');
const { ALL_SLIDES } = require('./slide_catalog');
const {
  ROOT,
  SHOTS,
  analyzeBody,
  navigateSlide,
  screenshotBlocked,
  deriveActual,
  generateHtml,
  generateIssueRegister,
  readUiText,
  waitForFlutter,
} = require('./lib');

const BASE = process.env.CLEANZA_E2E_BASE || 'http://localhost:5000';
const CDP_PORT = Number(process.env.CLEANZA_CHROME_DEBUG_PORT || 9333);
const PROFILE = path.join(ROOT, '.chrome-capture-profile');

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('Chrome executable not found.');
}

async function waitForCdp(port, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 3000 });
      await browser.close();
      return true;
    } catch (_) {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  return false;
}

async function launchChrome() {
  fs.mkdirSync(PROFILE, { recursive: true });
  const chrome = findChrome();
  const child = spawn(
    chrome,
    [
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${PROFILE}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--window-size=1280,900',
      `${BASE}/`,
    ],
    { detached: true, stdio: 'ignore', windowsHide: false },
  );
  child.unref();
  const ready = await waitForCdp(CDP_PORT, 45000);
  if (!ready) throw new Error('Chrome CDP did not become ready.');
  return child;
}

async function connectPage() {
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${CDP_PORT}`, { timeout: 15000 });
  const context = browser.contexts()[0] || (await browser.newContext());
  let page = context.pages().find((p) => /localhost:5000/i.test(p.url()));
  if (!page) page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 900 });
  return { browser, context, page, ownsBrowser: false };
}

async function build() {
  process.env.CLEANZA_E2E_BASE = BASE;
  fs.mkdirSync(SHOTS, { recursive: true });
  await launchChrome();
  const { browser, context, page } = await connectPage();
  const blockedPage = await context.newPage({ viewport: { width: 1280, height: 720 } });

  await bootstrapAppCheck(page, BASE);
  await page.waitForTimeout(8000);

  let session = await authSession();
  const records = [];
  let lastPersona = null;

  for (const slide of ALL_SLIDES) {
    const shotName = `${slide.roleKey}-${String(slide.roleStep).padStart(2, '0')}-${slide.slug}.png`;
    const shotRel = `screenshots/${shotName}`;
    const shotPath = path.join(ROOT, shotRel);

    let nav = { navigated: false };
    let text = '';

    if (slide.action === 'blocked') {
      await screenshotBlocked(blockedPage, slide, shotPath);
      nav = { navigated: false, blocker: slide.actionParams?.blocker };
    } else {
      if (lastPersona !== slide.personaStorage) {
        session = await authSession();
        await setActiveTestPersona(session, slide.personaStorage);
        await page.goto(`${BASE}${slide.homeRoute}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
        await softReload(page);
        await waitForFlutter(page, 10000);
        lastPersona = slide.personaStorage;
      }
      nav = await navigateSlide(page, BASE, slide, slide.homeRoute);
      if (!nav.navigated) {
        await screenshotBlocked(blockedPage, { ...slide, actionParams: { blocker: nav.blocker } }, shotPath);
      } else {
        await waitForFlutter(page, 4000);
        text = await readUiText(page);
        await page.screenshot({ path: shotPath, fullPage: true });
      }
      if (!text) text = await readUiText(page);
    }

    const analysis = analyzeBody(text, slide, shotPath);
    if (!nav.navigated && slide.action !== 'blocked') {
      analysis.result = 'BLOCKED';
      analysis.issues = [nav.blocker || 'Navigation failed'];
    }

    records.push({
      roleStep: slide.roleStep,
      role: slide.role,
      roleKey: slide.roleKey,
      screenTitle: slide.screenTitle,
      route: slide.route,
      description: slide.description,
      expectedBehavior: slide.expectedBehavior,
      actualBehavior: deriveActual(text, slide, nav),
      result: analysis.result,
      defects: analysis.issues,
      screenshot: shotRel,
      captureMode: `chrome-cdp:${CDP_PORT}`,
      capturedAt: new Date().toISOString(),
    });
    process.stdout.write(`[${records.length}/${ALL_SLIDES.length}] ${slide.screenTitle} => ${analysis.result}\n`);
  }

  await blockedPage.close().catch(() => {});
  await browser.close().catch(() => {});
  closeTokenServer();

  const manifest = { steps: records, updatedAt: new Date().toISOString(), totals: countByRole(records) };
  fs.writeFileSync(path.join(ROOT, 'manifest.json'), JSON.stringify(manifest, null, 2));
  generateHtml(manifest);
  generateIssueRegister(manifest);
  console.log(JSON.stringify({ ok: true, total: records.length, totals: manifest.totals }, null, 2));
}

function countByRole(records) {
  const out = {};
  for (const r of records) out[r.roleKey] = (out[r.roleKey] || 0) + 1;
  return out;
}

build().catch((e) => {
  console.error(e);
  process.exit(1);
});
