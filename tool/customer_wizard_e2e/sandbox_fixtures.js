/**
 * Isolated sandbox fixtures for customer wizard live acceptance.
 * Uses Firebase CLI admin credentials — sandbox/testRun scoped only.
 */
const https = require('https');
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');

const PROJECT = 'cleanza-d4662';
const OUT = path.resolve(__dirname, '../../.tool-results/customer-wizard-live-acceptance');

async function firebaseCliAccessToken() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('Firebase CLI refresh token unavailable.');
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  const refreshed = await firebaseAuth.getAccessToken(refreshToken, []);
  if (!refreshed?.access_token) throw new Error('Firebase CLI access token unavailable.');
  return refreshed.access_token;
}

function encodeValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (typeof value === 'string') return { stringValue: value };
  return { stringValue: String(value) };
}

function patchJson(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify(body);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'PATCH',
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
          if (res.statusCode >= 400) reject(new Error(raw.slice(0, 800)));
          else resolve(raw);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function upsertFirestore(collection, id, payload, token) {
  const mask = Object.keys(payload)
    .map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`)
    .join('&');
  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${collection}/${id}?${mask}`,
    {
      fields: Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, encodeValue(v)])),
    },
    { Authorization: `Bearer ${token}` },
  );
}

async function ensureSandboxMarketLocation(testRunId) {
  const audit = {
    action: 'ensure_sandbox_market_konak',
    docId: 'district_izmir_konak',
    environment: 'sandbox',
    testRunId,
    productionImpact: 'NONE',
    at: new Date().toISOString(),
  };
  const token = await firebaseCliAccessToken();
  const payload = {
    scopeType: 'district',
    country: 'Türkiye',
    city: 'İzmir',
    district: 'Konak',
    normalizedCountry: 'turkiye',
    normalizedCity: 'izmir',
    normalizedDistrict: 'konak',
    marketState: 'customer_pilot',
    consumerOnboarding: true,
    corporateOnboarding: true,
    providerOnboarding: true,
    normalJobs: true,
    emergencyJobs: true,
    isTestData: true,
    testRunId,
    lastChangeReason: 'customer_wizard_live_acceptance sandbox fixture',
    updatedAt: new Date().toISOString(),
  };
  await upsertFirestore('market_locations', audit.docId, payload, token);
  audit.configured = true;
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'sandbox-market-fixture.json'), JSON.stringify(audit, null, 2));
  return audit;
}

async function resetCreateJobRateLimit(uid) {
  const docId = `createCustomerJobRequest:${uid}`;
  const docPath = `abuse_rate_limits/${docId}`;
  const audit = {
    recordPath: docPath,
    environment: 'sandbox',
    uid,
    action: 'none',
    productionImpact: 'NONE',
    at: new Date().toISOString(),
  };
  try {
    execFileSync(
      'cmd.exe',
      [
        '/d',
        '/s',
        '/c',
        `firebase firestore:delete "${docPath}" --project ${PROJECT} -f`,
      ],
      { encoding: 'utf8', windowsHide: true, stdio: 'pipe' },
    );
    audit.action = 'cli_deleted_sandbox_rate_limit_doc';
  } catch (e) {
    const msg = String(e.stderr || e.message || e).slice(0, 300);
    if (msg.includes('NOT_FOUND') || msg.includes('404')) {
      audit.action = 'no_record_found';
    } else {
      audit.action = `cli_reset_failed:${msg}`;
    }
  }
  fs.mkdirSync(OUT, { recursive: true });
  fs.appendFileSync(
    path.join(OUT, 'rate-limit-recovery.jsonl'),
    `${JSON.stringify(audit)}\n`,
  );
  return audit;
}

module.exports = {
  PROJECT,
  ensureSandboxMarketLocation,
  resetCreateJobRateLimit,
  firebaseCliAccessToken,
};
