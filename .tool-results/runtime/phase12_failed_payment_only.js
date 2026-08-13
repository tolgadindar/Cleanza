/**
 * Isolated failed-payment sandbox check (Super Test only).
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
const REGION = 'us-central1';
const EMAIL = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const PROVIDER_UID = process.env.CLEANZA_PROVIDER_UID || 'VjOazWgiUbXWSvNXZRiLdr8gZIG2';
const OUT = path.resolve(__dirname, '../phase12-live/live-phase12-failed-payment.json');
const DEBUG_PORTS = (process.env.CLEANZA_CHROME_DEBUG_PORT || '58464,64579').split(',');

let appCheckToken = null;

function readApiKey() {
  return fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8').match(/apiKey:\s*'([^']+)'/)[1];
}

function postJson(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify(body);
    const req = https.request(
      { hostname: u.hostname, path: u.pathname + u.search, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...headers } },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          let parsed = raw;
          try { parsed = JSON.parse(raw); } catch (_) {}
          resolve({ status: res.statusCode, body: parsed });
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function unwrap(body) { return body?.result ?? body; }

async function setupAppCheck(page) {
  const fromChrome = await page.evaluate(() => localStorage.getItem('cleanza_app_check_debug_token'));
  if (fromChrome) {
    const exchangeRes = await postJson(
      `https://firebaseappcheck.googleapis.com/v1/projects/${PROJECT_NUMBER}/apps/${WEB_APP_ID}:exchangeDebugToken?key=${readApiKey()}`,
      { debug_token: fromChrome },
    );
    if (exchangeRes.body?.token) {
      appCheckToken = exchangeRes.body.token;
      return;
    }
  }
}

async function auth() {
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  return { uid: signIn.body.localId, token: signIn.body.idToken };
}

async function call(session, name, data) {
  const headers = { Authorization: `Bearer ${session.token}` };
  if (appCheckToken) headers['X-Firebase-AppCheck'] = appCheckToken;
  const res = await postJson(`https://${REGION}-${PROJECT}.cloudfunctions.net/${name}`, { data }, headers);
  if (res.status >= 400) throw new Error(`${name}:${res.status}:${JSON.stringify(res.body?.error || res.body).slice(0, 300)}`);
  return unwrap(res.body);
}

async function connectPage() {
  for (const port of DEBUG_PORTS) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port.trim()}`, { timeout: 15000 });
      const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
      if (page) return { browser, page };
      await browser.close().catch(() => {});
    } catch (_) {}
  }
  throw new Error('localhost:5000 tab missing');
}

async function main() {
  const { browser, page } = await connectPage();
  await setupAppCheck(page);
  const session = await auth();
  const userRes = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    null,
    { Authorization: `Bearer ${session.token}` },
  );
  const testRunId = userRes.body?.fields?.activeSuperTestRunId?.stringValue;
  const created = await call(session, 'createCustomerJobRequest', {
    categoryId: 'electric',
    categoryName: 'Elektrik',
    serviceName: 'Elektrik Tesisat',
    title: 'Phase 12 Failed Payment Only',
    description: 'Isolated failed payment fixture',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    addressLine: 'Phase12 Fail Only Cad. No:15',
    fullAddress: 'Phase12 Fail Only Cad. No:15, Alsancak, Konak, İzmir',
    customerFullName: 'Süper Test Müşteri',
    customerPhone: '+905551112233',
    identityNumber: '11111111110',
    isTestData: true,
    testRunId,
    requiresDiscovery: false,
    phoneVerified: true,
    media: [{ url: 'https://example.com/supertest/general_area.jpg', storagePath: 'supertest/general_area.jpg', mediaType: 'photo', groupId: 'general_area' }],
  });
  const jobId = created.jobId;
  const offerRes = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/offers`,
    {
      fields: {
        jobId: { stringValue: jobId },
        providerId: { stringValue: PROVIDER_UID },
        price: { doubleValue: 750 },
        status: { stringValue: 'pending' },
        isTestData: { booleanValue: true },
        testRunId: { stringValue: testRunId },
        createdAt: { timestampValue: new Date().toISOString() },
      },
    },
    { Authorization: `Bearer ${session.token}` },
  );
  const offerId = offerRes.body?.name?.split('/').pop();
  await call(session, 'acceptOfferForJob', { jobId, offerId, providerId: PROVIDER_UID });
  const checkout = await call(session, 'createIyzicoCheckoutSession', { jobId, offerId });
  const paymentIntentId = `iyz_${jobId}_${offerId}`;
  const payPage = await browser.newPage();
  await payPage.goto(checkout.paymentPageUrl, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await payPage.locator('#ccname').fill('Cleanza Test', { timeout: 15000 });
  await payPage.locator('#ccnumber').fill('4111111111111129', { timeout: 15000 });
  await payPage.locator('#ccexp').fill('12/30', { timeout: 15000 });
  await payPage.locator('#cccvc').fill('123', { timeout: 15000 });
  await payPage.locator('#iyz-payment-button').click({ timeout: 30000 });
  await payPage.waitForTimeout(15000);
  await payPage.close().catch(() => {});
  let failState = 'awaiting_customer_payment';
  for (let i = 0; i < 10; i += 1) {
    const st = await call(session, 'retrieveIyzicoPaymentStatus', { paymentIntentId });
    failState = st.state;
    if (failState === 'failed') break;
    await new Promise((r) => setTimeout(r, 4000));
  }
  const report = {
    pass: failState === 'failed',
    state: failState,
    blockedPaidHeld: failState !== 'paid_held',
    paymentIntentId: `${paymentIntentId.slice(0, 8)}…`,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  process.exit(report.pass ? 0 : 1);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
