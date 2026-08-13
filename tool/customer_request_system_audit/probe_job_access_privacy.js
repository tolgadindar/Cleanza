/**
 * Probe private customer subcollection access for unrelated user.
 */
const https = require('https');
const { signIn, PROJECT } = require('./simple_test_legal');

const PASSWORD = process.env.CLEANZA_TEST_PASSWORD || 'CleanzaTest123!';
const JOB_ID = process.argv[2] || 'sChW7UOPdPfS1Unvr3Pj';

function get(url, token) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https
      .get({ hostname: u.hostname, path: u.pathname + u.search, headers: { Authorization: `Bearer ${token}` } }, (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => resolve({ status: res.statusCode, body: raw.slice(0, 400) }));
      })
      .on('error', reject);
  });
}

async function main() {
  const owner = await signIn('customer.test@cleanza.com.tr', PASSWORD);
  const other = await signIn('discovery.test@cleanza.com.tr', PASSWORD);
  const provider = await signIn('provider.test@cleanza.com.tr', PASSWORD);
  const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${JOB_ID}`;

  const ownerJob = await get(base, owner.token);
  const otherJob = await get(base, other.token);
  const providerJob = await get(base, provider.token);
  const otherPrivate = await get(`${base}/private/customer`, other.token);
  const providerPrivate = await get(`${base}/private/customer`, provider.token);

  let ownerFields = {};
  try {
    ownerFields = JSON.parse(ownerJob.body).fields || {};
  } catch (_) {}

  let providerFields = {};
  try {
    providerFields = JSON.parse(providerJob.body).fields || {};
  } catch (_) {}

  console.log(
    JSON.stringify(
      {
        jobId: JOB_ID,
        ownerRead: ownerJob.status,
        otherCustomerJobRead: otherJob.status,
        providerJobRead: providerJob.status,
        otherPrivateCustomerRead: otherPrivate.status,
        providerPrivateCustomerRead: providerPrivate.status,
        ownerHasFullAddress: Boolean(ownerFields.fullAddress?.stringValue),
        providerFullAddress: providerFields.fullAddress?.stringValue || null,
        providerAddressLine: providerFields.addressLine?.stringValue || null,
        providerPublicLocation: providerFields.publicLocationText?.stringValue || null,
      },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
