/**
 * Locate latest Phase 12 sandbox gate fixture (masked output only).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const OUT = path.resolve(__dirname, '../phase12-live/fixture-locate.json');

function readApiKey() {
  return fs
    .readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8')
    .match(/apiKey:\s*'([^']+)'/)[1];
}

function mask(v) {
  const s = String(v || '');
  if (s.length <= 8) return '***';
  return `${s.slice(0, 4)}…${s.slice(-4)}`;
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
          try {
            resolve(JSON.parse(raw));
          } catch (_) {
            resolve(raw);
          }
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function field(f, key) {
  const v = f && f[key];
  if (!v) return null;
  if (v.stringValue != null) return v.stringValue;
  if (v.booleanValue != null) return v.booleanValue;
  return null;
}

async function main() {
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  const token = signIn.idToken;
  const uid = signIn.localId;

  const rows = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    {
      structuredQuery: {
        from: [{ collectionId: 'jobs' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'title' },
            op: 'EQUAL',
            value: { stringValue: 'Phase 12 iyzico Sandbox Gate' },
          },
        },
        limit: 10,
      },
    },
    { Authorization: `Bearer ${token}` },
  );

  const jobs = (Array.isArray(rows) ? rows : [])
    .filter((r) => r.document)
    .map((r) => {
      const id = r.document.name.split('/').pop();
      const f = r.document.fields || {};
      const customerId = field(f, 'customerId') || field(f, 'userId');
      return {
        id,
        title: field(f, 'title'),
        status: field(f, 'status') || field(f, 'firestoreStatus'),
        acceptedOfferId: field(f, 'acceptedOfferId'),
        paymentProvider: field(f, 'paymentProvider'),
        paymentState: field(f, 'paymentState'),
        testRunId: field(f, 'testRunId'),
        customerId,
        ownedBySession: customerId === uid,
      };
    });

  const phase12 = jobs.filter((j) => /phase 12/i.test(j.title || ''));
  const paymentPending = jobs.filter(
    (j) =>
      j.ownedBySession &&
      (j.status === 'payment_pending' || j.paymentState == null) &&
      j.acceptedOfferId,
  );
  const fixture =
    phase12.find((j) => j.ownedBySession && j.acceptedOfferId) ||
    paymentPending[0] ||
    phase12[0] ||
    null;

  const report = {
    found: !!fixture,
    sessionUidMasked: mask(uid),
    candidateCount: jobs.length,
    phase12Count: phase12.length,
    paymentPendingOwnedCount: paymentPending.length,
    jobIdMasked: fixture ? mask(fixture.id) : null,
    offerIdMasked: fixture ? mask(fixture.acceptedOfferId) : null,
    status: fixture?.status || null,
    paymentState: fixture?.paymentState || null,
    title: fixture?.title || null,
  };

  const runnerPath = path.resolve(__dirname, '../phase12-live/fixture-runner.private.json');
  if (fixture) {
    fs.writeFileSync(
      runnerPath,
      JSON.stringify(
        {
          jobId: fixture.id,
          offerId: fixture.acceptedOfferId,
          testRunId: fixture.testRunId,
          providerUid: process.env.CLEANZA_PROVIDER_UID || 'VjOazWgiUbXWSvNXZRiLdr8gZIG2',
        },
        null,
        2,
      ),
    );
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  if (!fixture) {
    console.log('FIXTURE_NOT_FOUND');
    process.exit(2);
  }
  console.log(`FIXTURE_FOUND job=${report.jobIdMasked} offer=${report.offerIdMasked}`);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
