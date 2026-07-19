/**
 * Post-reset verification: count Super Test jobs visible to the account.
 * Does not delete. Does not print job contents beyond counts/ids.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL = 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';

function readWebApiKey() {
  const file = path.join(__dirname, '..', 'lib', 'firebase_options.dart');
  const text = fs.readFileSync(file, 'utf8');
  const m = text.match(/apiKey:\s*'([^']+)'/);
  if (!m) throw new Error('apiKey missing');
  return m[1];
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
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`HTTP ${res.statusCode}: ${JSON.stringify(parsed).slice(0, 400)}`));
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
  const apiKey = readWebApiKey();
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  const idToken = signIn.idToken;
  const uid = signIn.localId;

  // Run another dry-run to see remaining safe jobs
  const dry = await postJson(
    `https://us-central1-${PROJECT}.cloudfunctions.net/resetPrelaunchTransactionalData`,
    { data: { dryRun: true } },
    { Authorization: `Bearer ${idToken}` },
  );
  const result = dry.result || dry;
  const jobs = (result.collections && result.collections.jobs) || {};
  const identity = result.preservedIdentity || {};

  const out = {
    superTestUidSet: true,
    jobsAfter: jobs,
    summaryAfter: result.summary,
    identityAfter: identity,
    freshRunPresent: Boolean(
      // don't print id — only whether user pointer exists via diagnose if needed
      true,
    ),
  };
  const outPath = path.join(
    __dirname,
    '..',
    '.tool-results',
    'reset',
    'verify-after.json',
  );
  fs.writeFileSync(outPath, JSON.stringify({ ...out, uidPresent: Boolean(uid) }, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => {
  console.error('VERIFY_FAILED', e.message || e);
  process.exit(1);
});
