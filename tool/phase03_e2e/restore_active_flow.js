/**
 * Restore Super Test customer active-flow pointer to existing open job.
 * Uses owner profile update (no Functions deploy required).
 */
const https = require('https');
const {
  authSession,
  listCustomerJobs,
  userPointers,
} = require('./helpers');

function patch(url, body, headers) {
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
        let r = '';
        res.on('data', (c) => (r += c));
        res.on('end', () => {
          let parsed = r;
          try {
            parsed = JSON.parse(r);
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

async function main() {
  const s = await authSession();
  const jobs = await listCustomerJobs(s);
  const job = jobs.find((j) => j.isTestData) || jobs[0];
  if (!job) throw new Error('No job');
  const url =
    'https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/users/' +
    s.uid +
    '?updateMask.fieldPaths=hasActiveCustomerFlow' +
    '&updateMask.fieldPaths=activeCustomerJobId' +
    '&updateMask.fieldPaths=activeCustomerProjectId' +
    '&updateMask.fieldPaths=activeCustomerFlowType' +
    '&updateMask.fieldPaths=updatedAt';
  const res = await patch(
    url,
    {
      fields: {
        hasActiveCustomerFlow: { booleanValue: true },
        activeCustomerJobId: { stringValue: job.id },
        activeCustomerProjectId: { stringValue: job.id },
        activeCustomerFlowType: { stringValue: 'discovery_request' },
        updatedAt: { timestampValue: new Date().toISOString() },
      },
    },
    { Authorization: `Bearer ${s.token}` },
  );
  console.log('patch', res.status, JSON.stringify(res.body).slice(0, 400));
  console.log('pointers', await userPointers(s));
  if (res.status >= 400) process.exit(1);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
