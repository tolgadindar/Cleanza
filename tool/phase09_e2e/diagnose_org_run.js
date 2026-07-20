const fs = require('fs');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL = 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = 'CleanzaTest123!';
const SUPER_ORG = 'cleanza_super_test_org';
const apiKey = fs
  .readFileSync(
    require('path').join(__dirname, '../../lib/firebase_options.dart'),
    'utf8',
  )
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

(async () => {
  const s = await req(
    'POST',
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  const tok = s.body.idToken;
  const uid = s.body.localId;

  const call = async (name, data) =>
    req(
      'POST',
      `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
      { data },
      { Authorization: 'Bearer ' + tok },
    );

  await call('ensureSuperTestAccount', {});
  const run = await call('startSuperTestRun', { scenarioType: 'normal_job' });
  const runId =
    run.body.result?.testRunId || run.body.result?.activeSuperTestRunId;
  console.log('runId', runId);
  await call('repairSuperTestRun', { testRunId: runId });

  const org = await req(
    'GET',
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/organizations/${SUPER_ORG}`,
    null,
    { Authorization: 'Bearer ' + tok },
  );
  const user = await req(
    'GET',
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${uid}`,
    null,
    { Authorization: 'Bearer ' + tok },
  );
  console.log(
    JSON.stringify(
      {
        orgTestRun: org.body.fields?.testRunId?.stringValue || null,
        orgIsTest: org.body.fields?.isTestData?.booleanValue,
        userRun: user.body.fields?.activeSuperTestRunId?.stringValue,
      },
      null,
      2,
    ),
  );
})().catch((e) => console.error(e));
