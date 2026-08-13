/**
 * Single live acceptance: Kapı/Pencere → Sineklik (customer.test sandbox).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const {
  signIn,
  call,
  ensureLegalTemplates,
  acceptWorkspaceLegal,
} = require('../customer_request_system_audit/simple_test_legal');
const {
  ensureSandboxMarketLocation,
  resetCreateJobRateLimit,
} = require('../customer_wizard_e2e/sandbox_fixtures');

const OUT = path.resolve(__dirname, '../../.tool-results/customer-live-runtime-cleanup');
const PASSWORD = process.env.CLEANZA_TEST_PASSWORD || 'CleanzaTest123!';
const EMAIL = 'customer.test@cleanza.com.tr';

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

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https
      .get({ hostname: u.hostname, path: u.pathname + u.search, headers }, (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(raw));
          } catch (_) {
            resolve(raw);
          }
        });
      })
      .on('error', reject);
  });
}

function field(f, k) {
  const v = f && f[k];
  if (!v) return null;
  if (v.stringValue != null) return v.stringValue;
  if (v.booleanValue != null) return v.booleanValue;
  return null;
}

async function readUser(session) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  return {
    testRunId: field(doc.fields, 'testRunId'),
    activeCustomerJobId: field(doc.fields, 'activeCustomerJobId'),
    hasActiveCustomerFlow: field(doc.fields, 'hasActiveCustomerFlow'),
  };
}

async function readJob(session, jobId) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = doc.fields || {};
  return {
    status: field(f, 'status'),
    categoryId: field(f, 'categoryId'),
    serviceName: field(f, 'serviceName'),
    publicLocationText: field(f, 'publicLocationText'),
    fullAddress: field(f, 'fullAddress'),
    eligibleProviderCount: field(f, 'eligibleProviderCount'),
    isTestData: field(f, 'isTestData'),
    testRunId: field(f, 'testRunId'),
  };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const session = await signIn(EMAIL, PASSWORD);
  let testRunId = `legal_gate_${session.uid}`;
  try {
    const userDoc = await getJson(
      `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/users/${session.uid}`,
      { Authorization: `Bearer ${session.token}` },
    );
    testRunId = field(userDoc.fields, 'testRunId') || 'manual_flow_role_testing';
  } catch (_) {
    testRunId = 'manual_flow_role_testing';
  }

  await call(session, 'resetSandboxCustomerJobTestState', {
    targetUid: session.uid,
    testRunId,
    dryRun: false,
  });
  await resetCreateJobRateLimit(session.uid);
  await ensureSandboxMarketLocation(testRunId);
  await ensureLegalTemplates(session);
  await acceptWorkspaceLegal(session, 'customer');

  const avail = await call(session, 'checkCustomerServiceAvailability', {
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    categoryId: 'kapi_pencere',
    categoryName: 'Kapı / Pencere',
    serviceId: 'sineklik',
    serviceName: 'Sineklik',
    requiresDiscovery: false,
  });

  const payload = {
    categoryId: 'kapi_pencere',
    categoryName: 'Kapı / Pencere',
    serviceId: 'sineklik',
    serviceName: 'Sineklik',
    serviceType: 'Sineklik',
    title: 'Sineklik — live runtime cleanup acceptance',
    description:
      'Kapı pencere sineklik canlı kabul testi — en az otuz karakter açıklama metni.',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    fullAddress: 'Atatürk Cad. No:12, Alsancak, Konak, İzmir',
    phoneVerified: true,
    preferredDateType: 'asap',
    preferredTimeRange: 'morning',
    urgency: 'planli',
    answers: { issue_type: ['screen_door'], urgency: 'planli', serviceType: 'Sineklik' },
    media: MEDIA,
    isTestData: true,
    testRunId,
  };

  let created = null;
  let createError = null;
  try {
    created = await call(session, 'createCustomerJobRequest', payload);
  } catch (e) {
    createError = String(e.message || e);
  }

  const jobId = created?.jobId || null;
  let job = null;
  let userAfter = null;
  if (jobId) {
    try {
      job = await readJob(session, jobId);
      userAfter = await readUser(session);
    } catch (e) {
      job = { readError: String(e.message || e) };
    }
  }

  const result = {
    at: new Date().toISOString(),
    email: EMAIL,
    uid: session.uid,
    testRunId,
    availability: avail,
    createError,
    created,
    job,
    userAfter,
    addressPrivate: job ? job.fullAddress == null && job.publicLocationText != null : null,
    activeJobVisible:
      userAfter?.hasActiveCustomerFlow === true &&
      userAfter?.activeCustomerJobId === jobId,
    pass:
      avail.available === true &&
      avail.reasonCode === 'available' &&
      !createError &&
      !!jobId &&
      userAfter?.activeCustomerJobId === jobId &&
      job?.fullAddress == null,
  };

  fs.writeFileSync(path.join(OUT, 'LIVE_REQUEST_RESULT.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.pass ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
