/**
 * Re-verify same-testRun offer resubmit → safe duplicate denial + stable counts.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const root = path.resolve(__dirname, '../..');
const PROJECT = 'cleanza-d4662';
const OUT = path.join(root, '.tool-results/phase11-live');
const fixture = JSON.parse(
  fs.readFileSync(path.join(OUT, 'bootstrap-run2-fixture.json'), 'utf8'),
);
const reportPath = path.join(OUT, 'bootstrap-repeatability.json');

function readApiKey() {
  return fs
    .readFileSync(path.join(root, 'lib/firebase_options.dart'), 'utf8')
    .match(/apiKey:\s*'([^']+)'/)[1];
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
          if (res.statusCode >= 400) {
            reject(new Error(JSON.stringify(parsed).slice(0, 900)));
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
        { hostname: u.hostname, path: u.pathname + u.search, headers },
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
      )
      .on('error', reject);
  });
}

async function main() {
  const sign = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
    {
      email:
        process.env.CLEANZA_SUPERTEST_EMAIL ||
        'cleanza.supertest@cleanza.com.tr',
      password: process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!',
      returnSecureToken: true,
    },
  );
  const token = sign.idToken;
  const teamId = fixture.teamId || '1RE3Lma8z0mNjNjVBGrh';

  const offerRows = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    {
      structuredQuery: {
        from: [{ collectionId: 'teamProjectOffers' }],
        where: {
          compositeFilter: {
            op: 'AND',
            filters: [
              {
                fieldFilter: {
                  field: { fieldPath: 'packageId' },
                  op: 'EQUAL',
                  value: { stringValue: fixture.packageId },
                },
              },
              {
                fieldFilter: {
                  field: { fieldPath: 'teamId' },
                  op: 'EQUAL',
                  value: { stringValue: teamId },
                },
              },
            ],
          },
        },
        limit: 20,
      },
    },
    { Authorization: `Bearer ${token}` },
  );
  const beforeOffers = Array.isArray(offerRows)
    ? offerRows.filter((r) => r.document).length
    : 0;

  const asg = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/teamProjects/${fixture.teamProjectId}/assignments`,
    { Authorization: `Bearer ${token}` },
  );
  const beforeAssign = ((asg.body && asg.body.documents) || []).length;

  let offerResponse;
  try {
    const r = await postJson(
      `https://us-central1-${PROJECT}.cloudfunctions.net/submitTeamProjectOffer`,
      {
        data: {
          packageId: fixture.packageId,
          teamId,
          offerId: fixture.teamOfferId,
          teamOfferId: fixture.teamOfferId,
          providerProjectPrice: 5000,
          estimatedDurationDays: 7,
          tradeBreakdown: [
            { title: 'A', providerPrice: 2500 },
            { title: 'B', providerPrice: 2500 },
          ],
          workPackageBreakdown: [
            { title: 'A', providerPrice: 2500 },
            { title: 'B', providerPrice: 2500 },
          ],
        },
      },
      { Authorization: `Bearer ${token}` },
    );
    offerResponse = r.result != null ? r.result : r;
  } catch (e) {
    offerResponse = { error: String(e.message || e) };
  }

  const offerRows2 = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    {
      structuredQuery: {
        from: [{ collectionId: 'teamProjectOffers' }],
        where: {
          compositeFilter: {
            op: 'AND',
            filters: [
              {
                fieldFilter: {
                  field: { fieldPath: 'packageId' },
                  op: 'EQUAL',
                  value: { stringValue: fixture.packageId },
                },
              },
              {
                fieldFilter: {
                  field: { fieldPath: 'teamId' },
                  op: 'EQUAL',
                  value: { stringValue: teamId },
                },
              },
            ],
          },
        },
        limit: 20,
      },
    },
    { Authorization: `Bearer ${token}` },
  );
  const afterOffers = Array.isArray(offerRows2)
    ? offerRows2.filter((r) => r.document).length
    : 0;
  const asg2 = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/teamProjects/${fixture.teamProjectId}/assignments`,
    { Authorization: `Bearer ${token}` },
  );
  const afterAssign = ((asg2.body && asg2.body.documents) || []).length;

  const errText = String(offerResponse.error || '');
  const safeDenial =
    errText.includes('açık değil') ||
    errText.includes('zaten teklif') ||
    errText.includes('already') ||
    offerResponse.idempotent === true;
  const countsStable = beforeOffers === afterOffers && beforeAssign === afterAssign;

  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  report.idempotency = {
    status: countsStable && safeDenial ? 'PASS' : 'FAIL',
    mode: offerResponse.idempotent
      ? 'idempotent_reuse'
      : 'safe_duplicate_denial',
    beforeOffers,
    afterOffers,
    beforeAssignments: beforeAssign,
    afterAssignments: afterAssign,
    offerResponse,
    sameTestRunId: fixture.testRunId,
    verifiedAt: new Date().toISOString(),
  };
  report.pass =
    report.runs.every((x) => x.status === 'PASS') &&
    report.runs[0].testRunId !== report.runs[1].testRunId &&
    report.idempotency.status === 'PASS';
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify(
      {
        pass: report.pass,
        idempotency: report.idempotency,
        runIds: report.runs.map((r) => r.testRunId),
      },
      null,
      2,
    ),
  );
  process.exit(report.pass ? 0 : 2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
