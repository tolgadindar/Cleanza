const fs = require('fs');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const PASS = process.env.CLEANZA_SUPERTEST_PASSWORD || '';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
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
        res.on('end', () => {
          let p = raw;
          try {
            p = JSON.parse(raw);
          } catch (_) {}
          resolve({ status: res.statusCode, body: p });
        });
      },
    );
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

(async () => {
  const auth = await req(
    'POST',
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASS, returnSecureToken: true },
  );
  const token = auth.body.idToken;
  const uid = auth.body.localId;
  console.log(JSON.stringify({ authHttp: auth.status, uid }));
  for (const id of [
    'ynpj396Yiyu1DhtxTXzM',
    'HxfqtQu90H24aEjp2QsO',
    '6FkcBBDhzj8vuQqL82yF',
  ]) {
    const d = await req(
      'GET',
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${id}`,
      null,
      { Authorization: 'Bearer ' + token },
    );
    const f = (d.body && d.body.fields) || {};
    console.log(
      JSON.stringify({
        id,
        http: d.status,
        status: f.status && f.status.stringValue,
        customerId: f.customerId && f.customerId.stringValue,
        isTestData: f.isTestData && f.isTestData.booleanValue,
        parent: f.parentDiscoveryJobId && f.parentDiscoveryJobId.stringValue,
      }),
    );
  }

  const pub = await req(
    'POST',
    `https://us-central1-${PROJECT}.cloudfunctions.net/approveWorkPlanJobsForPublishing`,
    {
      data: {
        parentJobId: 'ynpj396Yiyu1DhtxTXzM',
        childJobIds: ['HxfqtQu90H24aEjp2QsO'],
      },
    },
    { Authorization: 'Bearer ' + token },
  );
  console.log(JSON.stringify({ publishHttp: pub.status, publish: pub.body }));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
