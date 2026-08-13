/**
 * Complete rate-limited categories + unrelated access denial probes.
 */
const https = require('https');
const {
  signIn,
  call,
  PROJECT,
  ensureLegalTemplates,
  acceptWorkspaceLegal,
  simpleTestLegalRunId,
} = require('./simple_test_legal');
const {
  ensureSandboxMarketLocation,
  resetCreateJobRateLimit,
} = require('../customer_wizard_e2e/sandbox_fixtures');
const { CATEGORIES } = require('../customer_wizard_e2e/live_12_category_acceptance');
const { runCategory } = require('./run_simple_test_matrix');

const PASSWORD = process.env.CLEANZA_TEST_PASSWORD || 'CleanzaTest123!';
const REMAINING = ['Kapı / Pencere', 'İlaçlama / Haşere', 'Periyodik Bakım'];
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
            resolve({ status: res.statusCode, body: JSON.parse(raw) });
          } catch (_) {
            resolve({ status: res.statusCode, body: raw });
          }
        });
      })
      .on('error', reject);
  });
}

async function main() {
  const customerSession = await signIn('customer.test@cleanza.com.tr', PASSWORD);
  const providerSession = await signIn('provider.test@cleanza.com.tr', PASSWORD);
  const discoverySession = await signIn('discovery.test@cleanza.com.tr', PASSWORD);

  await ensureLegalTemplates(customerSession);
  await acceptWorkspaceLegal(customerSession, {
    testRunId: simpleTestLegalRunId(customerSession.uid),
    customerName: 'Test Müşteri',
  });

  const userDoc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${customerSession.uid}`,
    { Authorization: `Bearer ${customerSession.token}` },
  );
  const sandboxRunId =
    userDoc.body?.fields?.testRunId?.stringValue || 'manual_flow_role_testing';
  await ensureSandboxMarketLocation(sandboxRunId);
  await resetCreateJobRateLimit(customerSession.uid);

  const remainingCats = CATEGORIES.filter((c) => REMAINING.includes(c.label));
  const rows = [];
  for (const cat of remainingCats) {
    await resetCreateJobRateLimit(customerSession.uid);
    await new Promise((r) => setTimeout(r, 3000));
    const row = await runCategory(customerSession, providerSession, cat, sandboxRunId);
    rows.push(row);
    console.log('CATEGORY', JSON.stringify(row));
  }

  // Use pest job from earlier probe or create fresh
  await resetCreateJobRateLimit(customerSession.uid);
  let jobId = rows.find((r) => r.jobId)?.jobId || 'sChW7UOPdPfS1Unvr3Pj';

  const unrelatedCustomerRead = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${discoverySession.token}` },
  );
  const unrelatedProviderRead = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${providerSession.token}` },
  );

  const providerFields = unrelatedProviderRead.body?.fields || {};
  const providerFullAddress =
    providerFields.fullAddress?.stringValue ||
    providerFields.addressLine?.stringValue ||
    '';

  const out = {
    remainingCategories: rows,
    accessProbes: {
      unrelatedCustomerDenied: unrelatedCustomerRead.status === 403,
      unrelatedCustomerStatus: unrelatedCustomerRead.status,
      providerCanReadJob: unrelatedProviderRead.status === 200,
      providerAddressRestricted: !String(providerFullAddress).includes('No:'),
      providerPublicLocation:
        providerFields.publicLocationText?.stringValue || null,
    },
    jobId,
    probedAt: new Date().toISOString(),
  };
  console.log(JSON.stringify(out, null, 2));
  const allPass = rows.every((r) => r.RESULT === 'PASS');
  process.exit(allPass ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
