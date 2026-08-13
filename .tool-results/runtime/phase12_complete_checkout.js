/**
 * Complete pending iyzico Sandbox checkout for Phase 12 gate (no secrets logged).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const PROJECT_NUMBER = '257449390490';
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const PAYMENT_ID = process.env.CLEANZA_PAYMENT_INTENT_ID || 'iyz_tTDlhnvdPZ5nD6sQVtAc_1UtzotbpgUaKorprWChy';
const OUT = path.resolve(__dirname, '../phase12-live/iyzico-checkout-complete.json');

function readApiKey() {
  return fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8').match(/apiKey:\s*'([^']+)'/)[1];
}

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
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(raw) }));
    }).on('error', reject);
  });
}

async function completeCheckoutOnPage(page) {
  await page.waitForLoadState('networkidle', { timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(2000);
  await page.locator('#ccname').fill('Cleanza Test', { timeout: 15000 });
  await page.locator('#ccnumber').fill('5528790000000008', { timeout: 15000 });
  await page.locator('#ccexp').fill('12/30', { timeout: 15000 });
  await page.locator('#cccvc').fill('123', { timeout: 15000 });
  await page.locator('#iyz-payment-button').click({ timeout: 30000 });
  await page.waitForTimeout(8000);
  const pages = page.context().pages();
  const active = pages.find((p) => /iyzipay|3dsecure|3ds/i.test(p.url())) || page;
  const confirm = active.locator('button, input[type="submit"], a').filter({ hasText: /Onayla|Confirm|Submit|Başarılı|Success|Devam/i }).first();
  if (await confirm.count()) {
    await confirm.click({ timeout: 20000 }).catch(() => {});
  }
  await page.waitForTimeout(20000);
  const body = await page.locator('body').innerText().catch(() => '');
  return {
    submitted: true,
    bodySample: body.slice(0, 400),
    urlHost: (() => {
      try {
        return new URL(page.url()).hostname;
      } catch {
        return null;
      }
    })(),
  };
}

async function main() {
  const token = await adminToken();
  const privateSnap = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/paymentPrivate/${PAYMENT_ID}`,
    { Authorization: `Bearer ${token}` },
  );
  const paymentPageUrl = privateSnap.body?.fields?.paymentPageUrl?.stringValue;
  if (!paymentPageUrl) throw new Error('paymentPageUrl missing');

  const browser = await chromium.connectOverCDP(
    `http://127.0.0.1:${(process.env.CLEANZA_CHROME_DEBUG_PORT || '58464').split(',')[0].trim()}`,
    { timeout: 20000 },
  );
  const page = await browser.newPage();
  await page.goto(paymentPageUrl, { waitUntil: 'domcontentloaded', timeout: 120000 });
  const result = await completeCheckoutOnPage(page);
  await page.waitForTimeout(25000);

  const paymentSnap = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/payments/${PAYMENT_ID}`,
    { Authorization: `Bearer ${token}` },
  );
  const state = paymentSnap.body?.fields?.state?.stringValue || 'unknown';
  const report = {
    paymentIntentIdMasked: `${PAYMENT_ID.slice(0, 8)}…`,
    checkoutHost: new URL(paymentPageUrl).hostname,
    automation: result,
    paymentState: state,
    pass: state === 'paid_held',
    completedAt: new Date().toISOString(),
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  await browser.close().catch(() => {});
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 2);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
