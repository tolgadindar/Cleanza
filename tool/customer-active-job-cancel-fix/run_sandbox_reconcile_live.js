/**
 * Live sandbox regression for stale cancelled active-job pointer.
 * Job: elaFRj6IqpzfMFNkAdI0 (Musluk / Batarya Değişimi)
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { signIn, call } = require('../customer_request_system_audit/simple_test_legal');

const OUT = path.resolve(__dirname, '../../.tool-results/customer-active-job-cancel-fix');
const JOB_ID = 'elaFRj6IqpzfMFNkAdI0';
const EMAIL = 'customer.test@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_TEST_PASSWORD || 'CleanzaTest123!';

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

async function readUser(session) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  return {
    hasActiveCustomerFlow: field(doc.fields, 'hasActiveCustomerFlow'),
    activeCustomerJobId: field(doc.fields, 'activeCustomerJobId'),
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
    serviceName: field(f, 'serviceName'),
    title: field(f, 'title'),
  };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const session = await signIn(EMAIL, PASSWORD);
  const beforeUser = await readUser(session);
  const beforeJob = await readJob(session, JOB_ID);

  const reconcile = await call(session, 'reconcileCustomerActiveFlow', {});
  const afterUser = await readUser(session);

  const result = {
    at: new Date().toISOString(),
    jobId: JOB_ID,
    beforeUser,
    beforeJob,
    reconcile,
    afterUser,
    removedFromActive:
      beforeUser.hasActiveCustomerFlow === true &&
      afterUser.hasActiveCustomerFlow === false,
    refreshPersistence:
      afterUser.hasActiveCustomerFlow === false &&
      afterUser.activeCustomerJobId == null,
    pass:
      ['cancelled', 'canceled', 'customer_cancelled'].includes(
        String(beforeJob.status || '').toLowerCase(),
      ) &&
      afterUser.hasActiveCustomerFlow === false,
  };

  fs.writeFileSync(path.join(OUT, 'sandbox-cancelled-reconcile.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.pass ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
