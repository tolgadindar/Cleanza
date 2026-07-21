/**
 * Phase 11 closure — bootstrap repeatability (2 fresh runs + same-testRun idempotency).
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const https = require('https');

const root = path.resolve(__dirname, '../..');
const outDir = path.join(root, '.tool-results/phase11-live');
const fixturePath = path.join(outDir, 'live4-fixture.json');
const PROJECT = 'cleanza-d4662';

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

function field(fields, key) {
  const f = fields && fields[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  if (f.integerValue != null) return Number(f.integerValue);
  return null;
}

function runBoot(extraEnv = {}) {
  const env = {
    ...process.env,
    CLEANZA_PHASE11_LIVE4: '1',
    ...extraEnv,
  };
  const r = spawnSync(
    'node',
    [path.join(root, 'tool/phase07_e2e/bootstrap_fresh_team_project.js')],
    { cwd: root, env, encoding: 'utf8', stdio: 'inherit' },
  );
  return r.status ?? 1;
}

function snapshotFixture(label) {
  if (!fs.existsSync(fixturePath)) return { label, status: 'FAIL', missing: true };
  const f = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
  const dest = path.join(outDir, `bootstrap-${label}-fixture.json`);
  fs.writeFileSync(dest, JSON.stringify(f, null, 2));
  return {
    label,
    status: f.result === 'PASS' ? 'PASS' : 'FAIL',
    testRunId: f.testRunId,
    teamProjectId: f.teamProjectId,
    teamOfferId: f.teamOfferId || f.offerId,
    paymentId: f.paymentId,
    assignmentId: f.assignmentId,
    customerUid: f.customerUid,
    teamLeaderUid: f.teamLeaderUid,
    activeMemberId: f.activeMemberId,
    packageId: f.packageId,
    parentJobId: f.parentJobId,
    offerLegalNotes: f.offerLegalNotes || [],
    duplicateOffers: f.duplicateOffers ?? null,
    duplicateAcceptances: f.duplicateAcceptances ?? null,
    duplicatePayments: f.duplicatePayments ?? null,
    duplicateAssignments: f.duplicateAssignments ?? null,
    path: dest,
  };
}

async function auth() {
  const r = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
    {
      email:
        process.env.CLEANZA_SUPERTEST_EMAIL ||
        'cleanza.supertest@cleanza.com.tr',
      password: process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!',
      returnSecureToken: true,
    },
  );
  return { uid: r.localId, token: r.idToken };
}

async function call(session, name, data) {
  const r = await postJson(
    `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
    { data },
    { Authorization: `Bearer ${session.token}` },
  );
  return r.result != null ? r.result : r;
}

async function countOffers(session, packageId, teamId) {
  const rows = await postJson(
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
                  value: { stringValue: packageId },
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
    { Authorization: `Bearer ${session.token}` },
  );
  const docs = Array.isArray(rows) ? rows.filter((r) => r.document) : [];
  return docs.length;
}

async function countAssignments(session, teamProjectId) {
  const r = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/teamProjects/${teamProjectId}/assignments`,
    { Authorization: `Bearer ${session.token}` },
  );
  return ((r.body && r.body.documents) || []).length;
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const report = {
    startedAt: new Date().toISOString(),
    runs: [],
    idempotency: null,
    pass: false,
  };

  console.log('=== BOOTSTRAP RUN 1 (fresh) ===');
  const s1 = runBoot({ CLEANZA_PHASE11_FRESH_RUN: '1' });
  const run1 = snapshotFixture('run1');
  run1.exitCode = s1;
  report.runs.push(run1);
  if (s1 !== 0 || run1.status !== 'PASS') {
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(
      path.join(outDir, 'bootstrap-repeatability.json'),
      JSON.stringify(report, null, 2),
    );
    console.error('RUN1 FAIL');
    process.exit(2);
  }

  console.log('=== BOOTSTRAP RUN 2 (fresh) ===');
  const s2 = runBoot({ CLEANZA_PHASE11_FRESH_RUN: '1' });
  const run2 = snapshotFixture('run2');
  run2.exitCode = s2;
  report.runs.push(run2);
  if (s2 !== 0 || run2.status !== 'PASS') {
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(
      path.join(outDir, 'bootstrap-repeatability.json'),
      JSON.stringify(report, null, 2),
    );
    console.error('RUN2 FAIL');
    process.exit(2);
  }
  if (run1.testRunId === run2.testRunId) {
    report.failures = ['run1_run2_same_testRunId'];
  }

  console.log('=== SAME-TESTRUN IDEMPOTENCY (offer resubmit) ===');
  const session = await auth();
  const packageId = run2.packageId;
  const teamId =
    JSON.parse(fs.readFileSync(fixturePath, 'utf8')).teamId ||
    '1RE3Lma8z0mNjNjVBGrh';
  const offerId = run2.teamOfferId;
  const beforeOffers = await countOffers(session, packageId, teamId);
  const beforeAssign = await countAssignments(session, run2.teamProjectId);

  let idempotentOffer = null;
  try {
    idempotentOffer = await call(session, 'submitTeamProjectOffer', {
      packageId,
      teamId,
      offerId,
      teamOfferId: offerId,
      providerProjectPrice: 5000,
      estimatedDurationDays: 7,
      tradeBreakdown: [
        { title: 'Tesisat', providerPrice: 2500 },
        { title: 'Fayans', providerPrice: 2500 },
      ],
      workPackageBreakdown: [
        { title: 'Tesisat', providerPrice: 2500 },
        { title: 'Fayans', providerPrice: 2500 },
      ],
      generalNote: 'Phase11 idempotency',
    });
  } catch (e) {
    idempotentOffer = { error: String(e.message || e).slice(0, 400) };
  }

  const afterOffers = await countOffers(session, packageId, teamId);
  const afterAssign = await countAssignments(session, run2.teamProjectId);

  const errText = String(idempotentOffer?.error || '');
  const safeDuplicateDenial =
    errText.includes('açık değil') ||
    errText.includes('zaten teklif') ||
    errText.includes('already') ||
    errText.includes('FAILED_PRECONDITION');
  const countsStable = afterOffers === beforeOffers && afterAssign === beforeAssign;
  report.idempotency = {
    status:
      countsStable &&
      (idempotentOffer?.idempotent === true ||
        idempotentOffer?.ok === true ||
        safeDuplicateDenial)
        ? 'PASS'
        : 'FAIL',
    mode:
      idempotentOffer?.idempotent === true
        ? 'idempotent_reuse'
        : safeDuplicateDenial
          ? 'safe_duplicate_denial'
          : 'unknown',
    beforeOffers,
    afterOffers,
    beforeAssignments: beforeAssign,
    afterAssignments: afterAssign,
    offerResponse: idempotentOffer,
    sameTestRunId: run2.testRunId,
  };

  report.pass =
    run1.status === 'PASS' &&
    run2.status === 'PASS' &&
    run1.testRunId !== run2.testRunId &&
    report.idempotency.status === 'PASS';
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(
    path.join(outDir, 'bootstrap-repeatability.json'),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 2);
}

main().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
