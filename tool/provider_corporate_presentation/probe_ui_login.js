const fs = require('fs');
const { launchBrowser, loginAs, authSession, setActiveTestPersona, softReload } = require('../phase03_e2e/helpers');
const { readUiText, waitForFlutter } = require('./lib');

const BASE = process.env.CLEANZA_E2E_BASE || 'http://localhost:5000';

(async () => {
  const session = await authSession();
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await loginAs(page, 1); // provider workspace
  await setActiveTestPersona(session, 'provider_normal');
  await page.goto(`${BASE}/#/provider-home`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await softReload(page);
  await waitForFlutter(page, 8000);
  const text = await readUiText(page);
  const out = '.tool-results/provider-corporate-presentation/screenshots/_probe-ui.png';
  await page.screenshot({ path: out, fullPage: true });
  const size = fs.statSync(out).size;
  console.log(JSON.stringify({ textLen: text.length, textSnippet: text.slice(0, 300), screenshotSize: size }, null, 2));
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
