/**
 * Probe live child trade fields + offer for Phase 06 repair.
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
  if (f.arrayValue != null) {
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
  const out = { uid: auth.body.localId, children: [], offer: null, parentReport: null };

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
    const row = {
      id,
      http: d.status,
      status: field(f, 'status'),
      title: field(f, 'title'),
      category: field(f, 'category'),
      requiredTradeId: field(f, 'requiredTradeId'),
      tradeKey: field(f, 'tradeKey'),
      sequenceIndex: field(f, 'sequenceIndex'),
      phaseIndex: field(f, 'phaseIndex'),
      dependencyJobIds: field(f, 'dependencyJobIds'),
      visibleToNormalProviders: field(f, 'visibleToNormalProviders'),
      acceptedOfferId: field(f, 'acceptedOfferId'),
      testRunId: field(f, 'testRunId'),
    };
    if (id === 'ynpj396Yiyu1DhtxTXzM') {
      const report = f.discoveryReport && f.discoveryReport.mapValue
        ? f.discoveryReport.mapValue.fields
        : null;
      if (report) {
        out.parentReport = {
          selectedTrades: field(report, 'selectedTrades'),
          summary: field(report, 'summary'),
        };
        // Try workPlan child titles
        const wp = report.workPlan && report.workPlan.mapValue
          ? report.workPlan.mapValue.fields
          : null;
        if (wp) {
          out.parentReport.childJobIds = field(wp, 'childJobIds');
          out.parentReport.nextStep = field(wp, 'nextStep');
        }
      }
    } else {
      out.children.push(row);
    }
  }

  const offer = await req(
    'GET',
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/offers/V8tlnwJkJK0zDXqaPpu4`,
    null,
    { Authorization: 'Bearer ' + token },
  );
  const of = (offer.body && offer.body.fields) || {};
  out.offer = {
    http: offer.status,
    jobId: field(of, 'jobId'),
    providerId: field(of, 'providerId'),
    status: field(of, 'status'),
    price: field(of, 'price'),
    testRunId: field(of, 'testRunId'),
    isTestData: field(of, 'isTestData'),
  };

  fs.mkdirSync('.tool-results/phase06-live', { recursive: true });
  fs.writeFileSync(
    '.tool-results/phase06-live/probe-children-offer.json',
    JSON.stringify(out, null, 2),
  );
  console.log(JSON.stringify(out, null, 2));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
