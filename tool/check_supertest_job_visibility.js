const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL = 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';

function readWebApiKey() {
  const text = fs.readFileSync(
    path.join(__dirname, '..', 'lib', 'firebase_options.dart'),
    'utf8',
  );
  const m = text.match(/apiKey:\s*'([^']+)'/);
  if (!m) throw new Error('apiKey missing');
  return m[1];
}

function postJson(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify(body);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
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
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(JSON.stringify(parsed).slice(0, 500)));
            return;
          }
          resolve(parsed);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https
      .get(
        {
          hostname: u.hostname,
          path: u.pathname + u.search,
          headers,
        },
        (res) => {
          let raw = '';
          res.on('data', (c) => (raw += c));
          res.on('end', () => {
            let parsed = raw;
            try {
              parsed = JSON.parse(raw);
            } catch (_) {}
            if (res.statusCode && res.statusCode >= 400) {
              reject(new Error(JSON.stringify(parsed).slice(0, 500)));
              return;
            }
            resolve(parsed);
          });
        },
      )
      .on('error', reject);
  });
}

function fieldString(fields, key) {
  const f = fields && fields[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  if (f.nullValue !== undefined) return null;
  return null;
}

async function main() {
  const apiKey = readWebApiKey();
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  const uid = signIn.localId;
  const token = signIn.idToken;
  const user = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${uid}`,
    { Authorization: `Bearer ${token}` },
  );
  const fields = user.fields || {};
  const q = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    {
      structuredQuery: {
        from: [{ collectionId: 'jobs' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'customerId' },
            op: 'EQUAL',
            value: { stringValue: uid },
          },
        },
        limit: 50,
      },
    },
    { Authorization: `Bearer ${token}` },
  );
  const jobDocs = (Array.isArray(q) ? q : [])
    .filter((x) => x.document)
    .map((x) => x.document.name.split('/').pop());

  const out = {
    activeSuperTestRunId: fieldString(fields, 'activeSuperTestRunId')
      ? 'SET'
      : null,
    activeSuperTestParentJobId: fieldString(fields, 'activeSuperTestParentJobId'),
    hasActiveCustomerFlow: fieldString(fields, 'hasActiveCustomerFlow') === true,
    activeCustomerJobId: fieldString(fields, 'activeCustomerJobId'),
    jobsForCustomerCount: jobDocs.length,
    jobIdCountOnly: jobDocs.length,
  };
  fs.writeFileSync(
    path.join(__dirname, '..', '.tool-results', 'reset', 'supertest-visibility.json'),
    JSON.stringify(out, null, 2),
  );
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => {
  console.error('FAILED', e.message || e);
  process.exit(1);
});
