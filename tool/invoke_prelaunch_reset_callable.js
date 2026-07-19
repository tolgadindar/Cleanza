/**
 * Invoke resetPrelaunchTransactionalData as Super Test via Auth REST + callable.
 * Does not print tokens or passwords.
 *
 * Usage:
 *   node tool/invoke_prelaunch_reset_callable.js dry-run
 *   node tool/invoke_prelaunch_reset_callable.js execute
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const API_KEY = process.env.CLEANZA_FIREBASE_WEB_API_KEY || '';
const EMAIL = 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';

function readWebApiKey() {
  if (API_KEY) return API_KEY;
  const candidates = [
    path.join(__dirname, '..', 'lib', 'firebase_options.dart'),
    path.join(__dirname, '..', '.env'),
    path.join(__dirname, '..', 'web', 'index.html'),
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const m =
      text.match(/apiKey:\s*'([^']+)'/) ||
      text.match(/apiKey:\s*"([^"]+)"/) ||
      text.match(/AIza[0-9A-Za-z_-]{20,}/);
    if (m) return m[1] || m[0];
  }
  throw new Error('Firebase web API key not found');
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
            const err = new Error(
              `HTTP ${res.statusCode}: ${typeof parsed === 'string' ? parsed : JSON.stringify(parsed).slice(0, 500)}`,
            );
            err.statusCode = res.statusCode;
            err.body = parsed;
            reject(err);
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

async function signIn(apiKey) {
  const res = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    {
      email: EMAIL,
      password: PASSWORD,
      returnSecureToken: true,
    },
  );
  if (!res.idToken) throw new Error('signIn failed');
  return res.idToken;
}

async function callReset(idToken, payload) {
  // Callable v2 URL
  const url = `https://us-central1-${PROJECT}.cloudfunctions.net/resetPrelaunchTransactionalData`;
  return postJson(
    url,
    { data: payload },
    { Authorization: `Bearer ${idToken}` },
  );
}

async function main() {
  const mode = (process.argv[2] || 'dry-run').toLowerCase();
  const dryRun = mode !== 'execute';
  const apiKey = readWebApiKey();
  const idToken = await signIn(apiKey);
  const payload = dryRun
    ? { dryRun: true }
    : {
        dryRun: false,
        confirmationToken: 'CONFIRM_PRELAUNCH_RESET',
        mintFreshRun: true,
      };
  const result = await callReset(idToken, payload);
  const resultData = result.result || result;

  const outDir = path.join(__dirname, '..', '.tool-results', 'reset');
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outFile = path.join(
    outDir,
    `${dryRun ? 'dry-run' : 'execute'}-callable-${stamp}.json`,
  );
  fs.writeFileSync(outFile, JSON.stringify(resultData, null, 2));
  fs.writeFileSync(
    path.join(outDir, dryRun ? 'latest-dry-run.json' : 'latest-execute.json'),
    JSON.stringify(resultData, null, 2),
  );

  const summary = resultData.summary || {};
  const identity = resultData.preservedIdentity || {};
  console.log(
    JSON.stringify(
      {
        ok: resultData.ok,
        dryRun: resultData.dryRun,
        summary,
        preservedIdentity: identity,
        blockedSampleCount: (resultData.blockedSamples || []).length,
        freshRun: resultData.freshSuperTestRunId ? 'SET' : null,
        outFile,
      },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error('INVOKE_FAILED', e && e.message ? e.message : e);
  process.exit(1);
});
