/**
 * Live regression: Temizlik / Ev Temizliği with media (customer.test sandbox).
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

function field(f, k) {
  const v = f && f[k];
  if (!v) return null;
  if (v.stringValue != null) return v.stringValue;
  if (v.booleanValue != null) return v.booleanValue;
  return null;
}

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

async function readJob(session, jobId) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = doc.fields || {};
  return {
    status: field(f, 'status'),
    title: field(f, 'title'),
    categoryId: field(f, 'categoryId'),
    serviceName: field(f, 'serviceName'),
    fullAddress: field(f, 'fullAddress'),
    publicLocationText: field(f, 'publicLocationText'),
  };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const session = await signIn(EMAIL, PASSWORD);
  let testRunId = 'manual_flow_role_testing';
  const userDoc = await getJson(
    `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  testRunId = field(userDoc.fields, 'testRunId') || testRunId;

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
    categoryId: 'temizlik',
    categoryName: 'Temizlik',
    serviceId: 'temizlik',
    serviceName: 'Ev Temizliği',
    requiresDiscovery: false,
  });

  const payload = {
    categoryId: 'temizlik',
    categoryName: 'Temizlik',
    serviceId: 'temizlik',
    serviceName: 'Ev Temizliği',
    serviceType: 'Ev Temizliği',
    title: 'Ev Temizliği',
    description:
      'Temizlik canli regresyon testi otuz karakterden uzun aciklama metni.',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    fullAddress: 'Atatürk Cad. No:12, Alsancak, Konak, İzmir',
    phoneVerified: true,
    preferredDateType: 'asap',
    preferredTimeRange: 'morning',
    urgency: 'planli',
    answers: {
      rooms_to_clean: ['kitchen', 'living'],
      urgency: 'planli',
      serviceType: 'Ev Temizliği',
    },
    media: MEDIA,
    isTestData: true,
    testRunId,
  };

  const created = await call(session, 'createCustomerJobRequest', payload);
  const jobId = created?.jobId;
  const job = jobId ? await readJob(session, jobId) : null;
  const userAfter = await getJson(
    `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );

  const titleOk =
    job?.title &&
    !/mutfak yenileme|banyo yenileme/i.test(job.title) &&
    /temizlik|ev temizli/i.test(job.title);

  const result = {
    at: new Date().toISOString(),
    avail,
    created,
    job,
    jobId,
    titleOk,
    customerVisible:
      field(userAfter.fields, 'hasActiveCustomerFlow') === true &&
      field(userAfter.fields, 'activeCustomerJobId') === jobId,
    addressPrivate: job ? job.fullAddress == null && job.publicLocationText != null : null,
    pass:
      avail.available === true &&
      !!jobId &&
      titleOk &&
      field(userAfter.fields, 'activeCustomerJobId') === jobId,
  };

  fs.writeFileSync(path.join(OUT, 'temizlik-live-regression.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.pass ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
