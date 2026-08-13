/**
 * Stage 1 App Check + harmless callable verification without printing secrets.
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
const OUT = path.resolve(__dirname, '../phase12-live/appcheck-callable-verify.json');

function readApiKey() {
  return fs
    .readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8')
    .match(/apiKey:\s*'([^']+)'/)[1];
}

async function accessToken() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('Firebase CLI refresh token unavailable');
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  const refreshed = await firebaseAuth.getAccessToken(refreshToken, []);
  return refreshed.access_token;
}

function postJson(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify(body);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          let parsed = raw;
          try {
            parsed = JSON.parse(raw);
          } catch (_) {}
          resolve({ status: res.statusCode, body: parsed, raw });
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function main() {
  const report = {
    startedAt: new Date().toISOString(),
    debugTokenRegistered: false,
    appCheckExchangeOk: false,
    harmlessCallableOk: false,
    pass: false,
  };

  const fixturePath = path.resolve(__dirname, '../phase12-live/fixture-runner.private.json');
  const fixture = fs.existsSync(fixturePath)
    ? JSON.parse(fs.readFileSync(fixturePath, 'utf8'))
    : null;
  const paymentIntentId = fixture
    ? `iyz_${fixture.jobId}_${fixture.offerId}`
    : 'iyz_unknown_unknown';

  const debugToken = crypto.randomUUID();
  const bearer = await accessToken();
  const parent = `projects/${PROJECT_NUMBER}/apps/${WEB_APP_ID}`;
  const createRes = await postJson(
    `https://firebaseappcheck.googleapis.com/v1/${parent}/debugTokens`,
    {
      displayName: `phase12-gate-${new Date().toISOString().slice(0, 10)}`,
      token: debugToken,
    },
    { Authorization: `Bearer ${bearer}` },
  );
  if (createRes.status >= 400 && !/ALREADY_EXISTS/i.test(JSON.stringify(createRes.body))) {
    throw new Error(`debugTokenCreate:${createRes.status}`);
  }
  report.debugTokenRegistered = true;

  const exchangeRes = await postJson(
    `https://firebaseappcheck.googleapis.com/v1/projects/${PROJECT_NUMBER}/apps/${WEB_APP_ID}:exchangeDebugToken`,
    { debugToken, limitedUse: false },
    { Authorization: `Bearer ${bearer}` },
  );
  if (exchangeRes.status >= 400 || !exchangeRes.body?.token) {
    throw new Error(`appCheckExchange:${exchangeRes.status}`);
  }
  report.appCheckExchangeOk = true;
  const appCheckToken = exchangeRes.body.token;

  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  if (!signIn.body?.idToken) throw new Error('auth_failed');
  const idToken = signIn.body.idToken;

  const callableRes = await postJson(
    `https://${REGION}-${PROJECT}.cloudfunctions.net/retrieveIyzicoPaymentStatus`,
    { data: { paymentIntentId } },
    {
      Authorization: `Bearer ${idToken}`,
      'X-Firebase-AppCheck': appCheckToken,
    },
  );
  report.callableStatus = callableRes.status;
  if (callableRes.status === 401) {
    const err = callableRes.body?.error || callableRes.body;
    report.stopReason = `UNAUTHENTICATED:${JSON.stringify(err).slice(0, 120)}`;
  } else if (callableRes.status >= 400 && !/not-found|NOT_FOUND/i.test(JSON.stringify(callableRes.body))) {
    report.stopReason = `callable_error:${callableRes.status}`;
  } else {
    report.harmlessCallableOk = true;
    report.pass = true;
  }

  report.completedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(report.pass ? 'APPCHECK_CALLABLE_VERIFY_PASS' : `APPCHECK_CALLABLE_VERIFY_FAIL:${report.stopReason}`);
  process.exit(report.pass ? 0 : 1);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
