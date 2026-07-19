/**
 * Probe address fields on Phase 06 parent + paid child.
 */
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

function field(fields, key) {
  const f = fields && fields[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  if (f.integerValue != null) return Number(f.integerValue);
  if (f.doubleValue != null) return Number(f.doubleValue);
  if (f.geoPointValue) return f.geoPointValue;
  if (f.mapValue) {
    const o = {};
    for (const [k, v] of Object.entries(f.mapValue.fields || {})) {
      o[k] = field(f.mapValue.fields, k);
    }
    return o;
  }
  if (f.arrayValue) {
    return (f.arrayValue.values || []).map((v) =>
      v.stringValue != null ? v.stringValue : v,
    );
  }
  return null;
}

(async () => {
  const auth = await req(
    'POST',
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASS, returnSecureToken: true },
  );
  const token = auth.body.idToken;
  const out = {};
  for (const id of ['ynpj396Yiyu1DhtxTXzM', 'HxfqtQu90H24aEjp2QsO']) {
    const d = await req(
      'GET',
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${id}`,
      null,
      { Authorization: 'Bearer ' + token },
    );
    const f = d.body.fields || {};
    const row = { id };
    for (const k of Object.keys(f)) {
      if (/addr|locat|street|map|geo|lat|lng|city|district|neighbor|private/i.test(k)) {
        row[k] = field(f, k);
      }
    }
    out[id] = row;
  }
  fs.mkdirSync('.tool-results/phase06-live', { recursive: true });
  fs.writeFileSync(
    '.tool-results/phase06-live/probe-address.json',
    JSON.stringify(out, null, 2),
  );
  console.log(JSON.stringify(out, null, 2));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
