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
          if (res.statusCode >= 400) {
            reject(new Error(res.statusCode + ' ' + JSON.stringify(p).slice(0, 400)));
            return;
          }
          resolve(p);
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
  const ids = ['lac_5a821a931b3f4cc6', 'lac_323f88e215c96c32'];
  for (const id of ids) {
    try {
      const d = await req(
        'GET',
        `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/legalAcceptances/${id}`,
        null,
        { Authorization: 'Bearer ' + auth.idToken },
      );
      const f = d.fields || {};
      console.log(
        JSON.stringify({
          id,
          documentType: f.documentType && f.documentType.stringValue,
          status: f.acceptanceStatus && f.acceptanceStatus.stringValue,
          projectId: f.projectId && f.projectId.stringValue,
          isTestData: f.isTestData && f.isTestData.booleanValue,
        }),
      );
    } catch (e) {
      console.log(id, String(e.message).slice(0, 240));
    }
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
