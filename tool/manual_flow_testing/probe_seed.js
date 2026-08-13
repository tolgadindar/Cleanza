const fs = require('fs');
const https = require('https');
const path = require('path');

const REPO = path.resolve(__dirname, '../..');
const PROJECT = 'cleanza-d4662';
const src = fs.readFileSync(path.join(REPO, 'lib/firebase_options.dart'), 'utf8');
const apiKey = src.match(/apiKey:\s*'([^']+)'/)[1];
const EMAIL = 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';

function post(url, body, headers = {}) {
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
          if (res.statusCode >= 400) {
            reject(new Error(JSON.stringify(parsed).slice(0, 600)));
            return;
          }
          resolve(parsed);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function main() {
  const signIn = await post(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  const token = signIn.idToken;
  try {
    const seed = await post(
      `https://us-central1-${PROJECT}.cloudfunctions.net/seedSimpleTestAccounts`,
      { data: {} },
      { Authorization: `Bearer ${token}` },
    );
    const result = seed.result || seed;
    console.log('SEED_OK count=' + result.count);
    console.log(
      JSON.stringify(
        (result.accounts || []).map((a) => ({
          email: a.email,
          final: a.verification?.finalStatus,
          auth: a.verification?.auth,
        })),
        null,
        2,
      ),
    );
  } catch (e) {
    console.log('SEED_FAIL', e.message);
  }

  for (const email of [
    'customer.test@cleanza.com.tr',
    'provider.test@cleanza.com.tr',
    'discovery.test@cleanza.com.tr',
  ]) {
    try {
      const s = await post(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
        { email, password: 'CleanzaTest123!', returnSecureToken: true },
      );
      console.log('SIGNIN_OK', email, s.localId);
    } catch (e) {
      console.log('SIGNIN_FAIL', email, e.message.slice(0, 160));
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
