/**
 * Continue Phase 12 gate from paid_held through provider release (isolated fixture).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const PROJECT = 'cleanza-d4662';
const PROJECT_NUMBER = '257449390490';
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const REGION = 'us-central1';
const EMAIL = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const JOB_ID = process.env.CLEANZA_JOB_ID || 'tTDlhnvdPZ5nD6sQVtAc';
const OFFER_ID = process.env.CLEANZA_OFFER_ID || '1UtzotbpgUaKorprWChy';
const PAYMENT_ID = process.env.CLEANZA_PAYMENT_INTENT_ID || `iyz_${JOB_ID}_${OFFER_ID}`;
const OUT = path.resolve(__dirname, '../phase12-live/live-phase12-release-continuation.json');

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

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https.get({ hostname: u.hostname, path: u.pathname + u.search, headers }, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(raw) }); }
        catch { resolve({ status: res.statusCode, body: raw }); }
      });
    }).on('error', reject);
  });
}

function unwrap(body) { return body?.result ?? body; }

async function setupAppCheck() {
  const debugToken = crypto.randomUUID();
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], { encoding: 'utf8', windowsHide: true });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  const bearer = (await firebaseAuth.getAccessToken(refreshToken, [])).access_token;
  await postJson(`https://firebaseappcheck.googleapis.com/v1/projects/${PROJECT_NUMBER}/apps/${WEB_APP_ID}/debugTokens`, { displayName: 'phase12-release', token: debugToken }, { Authorization: `Bearer ${bearer}` }).catch(() => {});
  const exchange = await postJson(`https://firebaseappcheck.googleapis.com/v1/projects/${PROJECT_NUMBER}/apps/${WEB_APP_ID}:exchangeDebugToken?key=${readApiKey()}`, { debug_token: debugToken });
  appCheckToken = exchange.body?.token;
}

async function auth() {
  const signIn = await postJson(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`, { email: EMAIL, password: PASSWORD, returnSecureToken: true });
  return { uid: signIn.body.localId, token: signIn.body.idToken };
}

async function call(session, name, data) {
  const headers = { Authorization: `Bearer ${session.token}` };
  if (appCheckToken) headers['X-Firebase-AppCheck'] = appCheckToken;
  const res = await postJson(`https://${REGION}-${PROJECT}.cloudfunctions.net/${name}`, { data }, headers);
  if (res.status >= 400) throw new Error(`${name}:${res.status}:${JSON.stringify(res.body?.error || res.body).slice(0, 300)}`);
  return unwrap(res.body);
}

function field(fields, key) {
  const f = fields?.[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  return null;
}

async function readDoc(session, collection, id) {
  const res = await getJson(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${collection}/${id}`, { Authorization: `Bearer ${session.token}` });
  return res.body?.fields || {};
}

async function main() {
  const report = { paymentIntentId: PAYMENT_ID.slice(0, 8) + '…', jobId: JOB_ID.slice(0, 4) + '…', pass: false };
  await setupAppCheck();
  const session = await auth();
  const userFields = await readDoc(session, 'users', session.uid);
  const testRunId = field(userFields, 'activeSuperTestRunId');

  try {
    await call(session, 'approveIyzicoProviderRelease', { paymentIntentId: PAYMENT_ID, jobId: JOB_ID });
    report.earlyReleaseBlocked = false;
  } catch (e) {
    report.earlyReleaseBlocked = true;
    report.earlyReleaseError = String(e.message).slice(0, 200);
  }

  for (const step of ['on_the_way', 'arrived', 'started', 'finished']) {
    try { await call(session, 'advanceProviderWorkflow', { jobId: JOB_ID, step }); } catch (_) {}
  }
  try {
    await call(session, 'recordJobEvidenceStage', {
      jobId: JOB_ID,
      stage: 'final_delivery',
      media: [{ storagePath: 'test/final.jpg', mediaType: 'photo', groupId: 'final_delivery' }],
      isTestData: true,
      testRunId,
    });
  } catch (_) {}

  try {
    await call(session, 'confirmJobOtp', { jobId: JOB_ID, otp: '123456' });
    report.otpConfirmed = true;
  } catch (e) {
    report.otpConfirmed = false;
    report.otpError = String(e.message).slice(0, 200);
  }

  const release1 = await call(session, 'approveIyzicoProviderRelease', { paymentIntentId: PAYMENT_ID, jobId: JOB_ID });
  const release2 = await call(session, 'approveIyzicoProviderRelease', { paymentIntentId: PAYMENT_ID, jobId: JOB_ID });
  const payFields = await readDoc(session, 'payments', PAYMENT_ID);
  const jobFields = await readDoc(session, 'jobs', JOB_ID);
  report.release = {
    firstState: release1?.state,
    secondIdempotent: release2?.idempotent === true,
    paymentState: field(payFields, 'state'),
    jobPaymentState: field(jobFields, 'paymentState'),
  };
  report.pass = report.earlyReleaseBlocked === true && report.release.paymentState === 'provider_release_approved' && report.release.secondIdempotent === true;
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 2);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
