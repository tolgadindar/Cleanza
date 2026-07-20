const fs = require('fs');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL = 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = 'CleanzaTest123!';
const jobId = process.argv[2] || 'JEzuK804UJLTbX2e1z5J';

const apiKey = fs
  .readFileSync('lib/firebase_options.dart', 'utf8')
  .match(/apiKey:\s*'([^']+)'/)[1];

function req(method, url, body, headers) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = body ? JSON.stringify(body) : null;
    const r = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method,
        headers: {
          ...(data
            ? {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(data),
              }
            : {}),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => resolve({ status: res.statusCode, body: raw }));
      },
    );
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

(async () => {
  const s = await req(
    'POST',
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  const parsed = JSON.parse(s.body);
  const tok = parsed.idToken;
  const uid = parsed.localId;
  const user = await req(
    'GET',
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${uid}`,
    null,
    { Authorization: 'Bearer ' + tok },
  );
  const job = await req(
    'GET',
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    null,
    { Authorization: 'Bearer ' + tok },
  );
  const uf = JSON.parse(user.body).fields || {};
  const jf = JSON.parse(job.body).fields || {};
  console.log(
    JSON.stringify(
      {
        uid,
        activeRun: uf.activeSuperTestRunId && uf.activeSuperTestRunId.stringValue,
        isSuper: uf.isSuperTestAccount && uf.isSuperTestAccount.booleanValue,
        jobStatus: jf.status && jf.status.stringValue,
        jobRun: jf.testRunId && jf.testRunId.stringValue,
        isTestData: jf.isTestData && jf.isTestData.booleanValue,
        customerId: jf.customerId && jf.customerId.stringValue,
        approvalStatus: jf.approvalStatus && jf.approvalStatus.stringValue,
        organizationId: jf.organizationId && jf.organizationId.stringValue,
        match: (uf.activeSuperTestRunId && uf.activeSuperTestRunId.stringValue) ===
          (jf.testRunId && jf.testRunId.stringValue),
      },
      null,
      2,
    ),
  );

  // Minimal offer create probe
  const offerBody = {
    fields: {
      jobId: { stringValue: jobId },
      providerId: { stringValue: uid },
      price: { doubleValue: 1800 },
      status: { stringValue: 'pending' },
      createdAt: { timestampValue: new Date().toISOString() },
      isTestData: { booleanValue: true },
      testRunId: {
        stringValue: (jf.testRunId && jf.testRunId.stringValue) || 'x',
      },
    },
  };
  const created = await req(
    'POST',
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/offers`,
    offerBody,
    { Authorization: 'Bearer ' + tok },
  );
  console.log('offerCreate', created.status, created.body.slice(0, 500));
})().catch((e) => console.error(e));
