const fs = require('fs');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
const { injectSuperTestSession } = require('./auth_inject');
const { authSession, setActiveTestPersona, softReload } = require('../phase03_e2e/helpers');
const { readUiText, waitForFlutter } = require('./lib');

const BASE = process.env.CLEANZA_E2E_BASE || 'http://localhost:5000';

(async () => {
  const session = await authSession();
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: false,
    args: ['--enable-unsafe-swiftshader', '--window-size=1280,900'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await injectSuperTestSession(page, BASE, process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!');
  await setActiveTestPersona(session, 'provider_normal');
  await page.goto(`${BASE}/#/provider-home`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await softReload(page);
  await waitForFlutter(page, 12000);
  const text = await readUiText(page);
  const out = '.tool-results/provider-corporate-presentation/screenshots/_probe-chrome.png';
  await page.screenshot({ path: out, fullPage: true });
  const size = fs.statSync(out).size;
  console.log(JSON.stringify({ textLen: text.length, textSnippet: text.slice(0, 300), screenshotSize: size }, null, 2));
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
