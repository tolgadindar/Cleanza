/**
 * Batch capture all provider/corporate presentation slides (sandbox only).
 * Prefers Cursor Browser CDP session; falls back to Playwright login.
 */
const fs = require('fs');
const path = require('path');
const {
  requirePassword,
  authSession,
  setActiveTestPersona,
  launchBrowser,
  softReload,
  bodyText,
} = require('../phase03_e2e/helpers');
const { ALL_SLIDES } = require('./slide_catalog');
const { connectCursorBrowser } = require('./cdp');
const { injectSuperTestSession } = require('./auth_inject');
const {
  ROOT,
  SHOTS,
  MANIFEST,
  analyzeBody,
  navigateSlide,
  screenshotBlocked,
  deriveActual,
  generateHtml,
  generateIssueRegister,
  ensureSuperTestLogin,
  waitForFlutter,
} = require('./lib');

const BASE = process.env.CLEANZA_E2E_BASE || 'http://localhost:5000';

async function captureAll() {
  process.env.CLEANZA_E2E_BASE = BASE;
  requirePassword();
  const session = await authSession();

  let browser;
  let appPage;
  let blockedPage;
  let ownsBrowser = true;
  let captureMode = 'playwright';

  const cdp = await connectCursorBrowser();
  if (cdp) {
    browser = cdp.browser;
    appPage = cdp.page;
    ownsBrowser = false;
    captureMode = `cdp:${cdp.port}`;
    blockedPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  } else {
    browser = await launchBrowser();
    appPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    blockedPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await injectSuperTestSession(appPage, BASE, process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!');
  }

  const records = [];
  let lastPersona = null;

  for (const slide of ALL_SLIDES) {
    if (lastPersona !== slide.personaStorage) {
      await setActiveTestPersona(session, slide.personaStorage);
      await appPage.goto(`${BASE}${slide.homeRoute}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await softReload(appPage);
      await waitForFlutter(appPage);
      lastPersona = slide.personaStorage;
    }

    const shotName = `${slide.roleKey}-${String(slide.roleStep).padStart(2, '0')}-${slide.slug}.png`;
    const shotRel = `screenshots/${shotName}`;
    const shotPath = path.join(ROOT, shotRel);
    fs.mkdirSync(SHOTS, { recursive: true });

    let nav = { navigated: false };
    let text = '';

    if (slide.action === 'blocked') {
      await screenshotBlocked(blockedPage, slide, shotPath);
      nav = { navigated: false, blocker: slide.actionParams?.blocker };
    } else {
      nav = await navigateSlide(appPage, BASE, slide, slide.homeRoute);
      if (!nav.navigated) {
        await screenshotBlocked(blockedPage, { ...slide, actionParams: { blocker: nav.blocker } }, shotPath);
      } else {
        await waitForFlutter(appPage, 3000);
        text = await readUiText(appPage);
        await appPage.screenshot({ path: shotPath, fullPage: true });
      }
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
      captureMode,
      capturedAt: new Date().toISOString(),
    });

    process.stdout.write(`[${records.length}/${ALL_SLIDES.length}] ${slide.role} #${slide.roleStep} ${slide.screenTitle} => ${analysis.result}\n`);
  }

  if (ownsBrowser) await browser.close();
  else await blockedPage.close().catch(() => {});

  const manifest = {
    steps: records,
    updatedAt: new Date().toISOString(),
    totals: countByRole(records),
    captureMode,
  };
  fs.mkdirSync(ROOT, { recursive: true });
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
  generateHtml(manifest);
  generateIssueRegister(manifest);
  return manifest;
}

function countByRole(records) {
  const out = {};
  for (const r of records) {
    out[r.roleKey] = (out[r.roleKey] || 0) + 1;
  }
  return out;
}

captureAll()
  .then((m) => {
    console.log(JSON.stringify({ ok: true, totals: m.totals, total: m.steps.length, captureMode: m.captureMode }, null, 2));
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
