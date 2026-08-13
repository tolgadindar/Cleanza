const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
const { authSession, setActiveTestPersona, softReload } = require('../phase03_e2e/helpers');
const { bootstrapAppCheck, closeTokenServer } = require('./bootstrap_playwright');
const { readUiText, waitForFlutter } = require('./lib');

const BASE = 'http://localhost:5000';
const CDP_PORT = 9333;
const PROFILE = path.resolve(__dirname, '../../.tool-results/provider-corporate-presentation/.chrome-capture-profile');

function findChrome() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('Chrome not found');
}

(async () => {
  fs.mkdirSync(PROFILE, { recursive: true });
  const child = spawn(findChrome(), [
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${PROFILE}`,
    '--no-first-run',
    '--window-size=1280,900',
    `${BASE}/`,
  ], { detached: true, stdio: 'ignore' });
  child.unref();
  await new Promise((r) => setTimeout(r, 6000));

  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${CDP_PORT}`);
  const page = browser.contexts()[0].pages()[0];
  await bootstrapAppCheck(page, BASE);
  await page.waitForTimeout(8000);
  const session = await authSession();
  await setActiveTestPersona(session, 'provider_normal');
  await page.goto(`${BASE}/#/provider-home`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await softReload(page);
  await waitForFlutter(page, 12000);
  const text = await readUiText(page);
  const out = '.tool-results/provider-corporate-presentation/screenshots/_probe-cdp.png';
  await page.screenshot({ path: out, fullPage: true });
  const size = fs.statSync(out).size;
  const hasFlutter = await page.evaluate(() => !!document.querySelector('flutter-view,flt-glass-pane'));
  console.log(JSON.stringify({ textLen: text.length, textSnippet: text.slice(0, 300), screenshotSize: size, hasFlutter }, null, 2));
  await browser.close();
  closeTokenServer();
})().catch((e) => { console.error(e); process.exit(1); });
