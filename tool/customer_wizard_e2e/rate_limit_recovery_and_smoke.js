/**
 * Sandbox rate-limit recovery + smoke test for customer job create active flow.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { auth, call, PROJECT } = require('../phase11_e2e/shared_bootstrap');
const {
  ensureSandboxMarketLocation,
  resetCreateJobRateLimit,
} = require('./sandbox_fixtures');

const OUT = path.resolve(__dirname, '../../.tool-results/customer-wizard-live-acceptance');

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
          if (res.statusCode >= 400) {
            reject(new Error(raw.slice(0, 800)));
            return;
          }
          resolve(raw);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function deleteDoc(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'DELETE',
        headers,
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          if (res.statusCode >= 400 && res.statusCode !== 404) {
            reject(new Error(raw.slice(0, 800)));
            return;
          }
          resolve({ status: res.statusCode, raw });
        });
      },
    );
    req.on('error', reject);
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
              resolve({ status: res.statusCode, body: JSON.parse(raw) });
            } catch (_) {
              resolve({ status: res.statusCode, body: raw });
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
  if (f.booleanValue != null) return f.booleanValue;
  if (f.integerValue != null) return Number(f.integerValue);
  return null;
}

const MEDIA = [
  {
    url: 'https://firebasestorage.googleapis.com/v0/b/cleanza-d4662.appspot.com/o/supertest%2Fwizard.jpg?alt=media',
    type: 'image',
    storagePath: 'supertest/wizard.jpg',
    fileName: 'wizard.jpg',
    contentType: 'image/jpeg',
    sizeBytes: 2048,
  },
];

async function resetRateLimit(session) {
  const audit = await resetCreateJobRateLimit(session.uid);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'rate-limit-recovery.json'), JSON.stringify(audit, null, 2));
  return audit;
}

async function smokeTest(session, testRunId) {
  const created = await call(session, 'createCustomerJobRequest', {
    categoryId: 'temizlik',
    categoryName: 'Temizlik',
    serviceName: 'Ev Temizliği',
    title: `Smoke active flow ${Date.now()}`,
    description:
      'Smoke test for setCustomerActiveFlow after deploy — thirty chars minimum.',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    addressLine: 'Atatürk Cad. No:12',
    fullAddress: 'Atatürk Cad. No:12, Alsancak, Konak, İzmir',
    isTestData: true,
    testRunId,
    phoneVerified: true,
    preferredDateType: 'asap',
    preferredTimeRange: 'morning',
    urgency: 'planli',
    answers: { rooms_to_clean: ['living'], urgency: 'planli', serviceType: 'Ev Temizliği' },
    media: MEDIA,
  });
  const jobId = created.jobId;
  const userDoc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const jobDoc = jobId
    ? await getJson(
        `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
        { Authorization: `Bearer ${session.token}` },
      )
    : { status: 0, body: {} };
  const uf = userDoc.body?.fields ?? {};
  const jf = jobDoc.body?.fields ?? {};
  return {
    jobId,
    created,
    hasActiveCustomerFlow: field(uf, 'hasActiveCustomerFlow'),
    activeCustomerJobId: field(uf, 'activeCustomerJobId'),
    activeCustomerFlowType: field(uf, 'activeCustomerFlowType'),
    jobCategoryId: field(jf, 'categoryId'),
    jobStatus: field(jf, 'status'),
    isTestData: field(jf, 'isTestData'),
    testRunId: field(jf, 'testRunId'),
    pass:
      !!jobId &&
      field(uf, 'hasActiveCustomerFlow') === true &&
      field(uf, 'activeCustomerJobId') === jobId &&
      field(jf, 'categoryId') === 'temizlik',
  };
}

async function main() {
  const session = await auth();
  const user = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const testRunId =
    field(user.body?.fields, 'activeSuperTestRunId') || `wizard_smoke_${Date.now()}`;
  const marketAudit = await ensureSandboxMarketLocation(testRunId);
  console.log('MARKET_FIXTURE', JSON.stringify(marketAudit));
  const rateAudit = await resetRateLimit(session);
  console.log('RATE_LIMIT', JSON.stringify(rateAudit));
  const smoke = await smokeTest(session, testRunId);
  console.log('SMOKE', JSON.stringify(smoke));
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(
    path.join(OUT, 'smoke-active-flow.json'),
    JSON.stringify({ rateAudit, smoke, at: new Date().toISOString() }, null, 2),
  );
  process.exit(smoke.pass ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
