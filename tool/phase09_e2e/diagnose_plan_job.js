const fs = require('fs');
const https = require('https');
const path = require('path');

const PROJECT = 'cleanza-d4662';
const EMAIL = 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = 'CleanzaTest123!';
const planId = process.argv[2];
const jobId = process.argv[3];
const apiKey = fs
  .readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8')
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
        res.on('end', () => {
          let parsed = raw;
          try {
            parsed = JSON.parse(raw);
          } catch (_) {}
          resolve({ status: res.statusCode, body: parsed });
        });
      },
    );
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

function sv(fields, key) {
  const f = fields && fields[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  if (f.nullValue !== undefined) return null;
  return f;
}

(async () => {
  const s = await req(
    'POST',
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  const tok = s.body.idToken;
  const auth = { Authorization: 'Bearer ' + tok };
  const plan = await req(
    'GET',
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/maintenancePlans/${planId}`,
    null,
    auth,
  );
  const job = await req(
    'GET',
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    null,
    auth,
  );
  const pf = plan.body.fields || {};
  const jf = job.body.fields || {};
  console.log(
    JSON.stringify(
      {
        planStatus: plan.status,
        planTestRun: sv(pf, 'testRunId'),
        planIsTest: sv(pf, 'isTestData'),
        jobStatus: job.status,
        jobTestRun: sv(jf, 'testRunId'),
        jobIsTest: sv(jf, 'isTestData'),
        jobStatusField: sv(jf, 'status'),
      },
      null,
      2,
    ),
  );
})().catch((e) => console.error(e));
