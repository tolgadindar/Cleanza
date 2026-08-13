const fs = require('fs');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
const { authSession, setActiveTestPersona, softReload } = require('../phase03_e2e/helpers');
const { EMAIL } = require('./auth_inject');
const { bootstrapAppCheck, closeTokenServer } = require('./bootstrap_playwright');
const { ensureSuperTestLogin, readUiText, waitForFlutter } = require('./lib');

const BASE = process.env.CLEANZA_E2E_BASE || 'http://localhost:5000';

(async () => {
  const session = await authSession();
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await bootstrapAppCheck(page, BASE);
  await ensureSuperTestLogin(page, BASE, EMAIL, process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!');
  await setActiveTestPersona(session, 'provider_normal');
  await page.goto(`${BASE}/#/provider-home`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await softReload(page);
  await waitForFlutter(page, 12000);
  const text = await readUiText(page);
  const out = '.tool-results/provider-corporate-presentation/screenshots/_probe-ui-after-bootstrap.png';
  await page.screenshot({ path: out, fullPage: true });
  const size = fs.statSync(out).size;
  console.log(JSON.stringify({ textLen: text.length, textSnippet: text.slice(0, 300), screenshotSize: size }, null, 2));
  await browser.close();
  closeTokenServer();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
