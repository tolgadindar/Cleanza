/**
 * Probe iyzico sandbox checkout page structure (no secrets in output).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const PAYMENT_ID = process.env.CLEANZA_PAYMENT_INTENT_ID || 'iyz_tTDlhnvdPZ5nD6sQVtAc_1UtzotbpgUaKorprWChy';
const OUT = path.resolve(__dirname, '../phase12-live/iyzico-page-structure.json');

async function adminToken() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], { encoding: 'utf8', windowsHide: true });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  return (await firebaseAuth.getAccessToken(refreshToken, [])).access_token;
}

function getJson(url, headers) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https.get({ hostname: u.hostname, path: u.pathname + u.search, headers }, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => resolve(JSON.parse(raw)));
    }).on('error', reject);
  });
}

async function main() {
  const token = await adminToken();
  const privateSnap = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/paymentPrivate/${PAYMENT_ID}`,
    { Authorization: `Bearer ${token}` },
  );
  const paymentPageUrl = privateSnap.fields?.paymentPageUrl?.stringValue;
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${(process.env.CLEANZA_CHROME_DEBUG_PORT || '58464').split(',')[0].trim()}`, { timeout: 20000 });
  const page = await browser.newPage();
  await page.goto(paymentPageUrl, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(5000);
  const structure = await page.evaluate(() => {
    const inputs = [...document.querySelectorAll('input, select, button')].slice(0, 40).map((el) => ({
      tag: el.tagName,
      type: el.getAttribute('type'),
      name: el.getAttribute('name'),
      id: el.id,
      placeholder: el.getAttribute('placeholder'),
      text: el.tagName === 'BUTTON' ? el.textContent?.trim().slice(0, 40) : null,
    }));
    return {
      url: location.href.split('?')[0],
      title: document.title,
      bodySample: document.body?.innerText?.slice(0, 1500) || '',
      inputs,
      frameCount: window.frames.length,
    };
  });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(structure, null, 2));
  console.log(JSON.stringify({ inputCount: structure.inputs.length, title: structure.title, bodyHead: structure.bodySample.slice(0, 300) }, null, 2));
  await page.close().catch(() => {});
}

main().catch((e) => { console.error(e.message); process.exit(1); });
