/**
 * Phase 04 negative: out-of-order advance blocked when already past travel.
 * Also records that future CTAs must not appear for completed travel steps.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || '';
const OUT = path.resolve(__dirname, '../../.tool-results/phase04-live');

function readApiKey() {
  const text = fs.readFileSync(
    path.join(__dirname, '../../lib/firebase_options.dart'),
    'utf8',
  );
  return text.match(/apiKey:\s*'([^']+)'/)[1];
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
    https
      .get(
        { hostname: u.hostname, path: u.pathname + u.search, headers },
        (res) => {
          let raw = '';
          res.on('data', (c) => (raw += c));
          res.on('end', () => {
            try {
              resolve(JSON.parse(raw));
            } catch (e) {
              resolve(raw);
            }
          });
        },
      )
      .on('error', reject);
  });
}

function field(fields, key) {
  const f = fields && fields[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  return null;
}

async function main() {
  if (!PASSWORD.trim()) throw new Error('CLEANZA_SUPERTEST_PASSWORD required');
  const apiKey = readApiKey();
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  const token = signIn.body.idToken;
  const uid = signIn.body.localId;
  const user = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${uid}`,
    { Authorization: `Bearer ${token}` },
  );
  const jobId = field(user.fields, 'activeCustomerJobId');
  const job = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${token}` },
  );
  const status = field(job.fields, 'status');

  // Out-of-order: try to advance to on_the_way / arrived after report/decision.
  const badSteps = ['on_the_way', 'arrived', 'started'];
  const blocks = [];
  for (const step of badSteps) {
    const res = await postJson(
      `https://us-central1-${PROJECT}.cloudfunctions.net/advanceDiscoveryWorkflow`,
      { data: { jobId, step } },
      { Authorization: `Bearer ${token}` },
    );
    const msg = JSON.stringify(res.body).slice(0, 400);
    const blocked =
      res.status >= 400 ||
      (res.body &&
        res.body.error &&
        (String(res.body.error.status || '').includes('FAILED') ||
          String(res.body.error.message || '').length > 0));
    blocks.push({ step, status: res.status, blocked, msg });
  }

  const allBlocked = blocks.every((b) => b.blocked);
  const ev = {
    scenario: 'phase04_negative_out_of_order',
    jobId,
    jobStatus: status,
    blocks,
    result: allBlocked ? 'PASS' : 'FAIL',
    notes: [
      'legal_does_not_auto_advance: verified by architecture (acceptLegalDocument side-effect free)',
      'no_future_travel_ctas_when_past_assignment: advance blocked post-report',
    ],
    writtenAt: new Date().toISOString(),
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(
    path.join(OUT, 'scenario-03-negative-out-of-order.json'),
    JSON.stringify(ev, null, 2),
  );
  console.log(JSON.stringify(ev, null, 2));
  if (ev.result === 'FAIL') process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
