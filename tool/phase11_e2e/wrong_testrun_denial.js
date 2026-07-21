/**
 * Wrong testRunId denial using startSuperTestRun (canonical) — no Firestore user patch.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const OUT = path.resolve(__dirname, '../../.tool-results/phase11-live');
const FIXTURE = path.join(OUT, 'live4-fixture.json');
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD =
  process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';

function readApiKey() {
  return fs
    .readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8')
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
            const err = new Error(JSON.stringify(parsed).slice(0, 900));
            err.status = res.statusCode;
            reject(err);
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

function soft(e) {
  return String(e.message || e).slice(0, 400);
}

function turkishFacing(msg) {
  const m = String(msg || '');
  const hasTr =
    /test kaydı|aktif test|ait değil|Yetkisiz|izin|eşleşmiyor|gerekli/i.test(m);
  const raw =
    /stack trace|firebase_auth|cloud_firestore|INTERNAL/i.test(m) && !hasTr;
  return { msg: m.slice(0, 280), rawTechnical: raw, hasTurkish: hasTr };
}

async function auth(email, password) {
  const r = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
    { email, password, returnSecureToken: true },
  );
  return { uid: r.localId, token: r.idToken, email };
}

async function call(session, name, data) {
  const r = await postJson(
    `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
    { data },
    { Authorization: `Bearer ${session.token}` },
  );
  return r.result != null ? r.result : r;
}

async function expectDenied(label, fn) {
  try {
    const out = await fn();
    return {
      label,
      denied: false,
      failure: label + '_ALLOWED',
      facing: null,
      out,
    };
  } catch (e) {
    const facing = turkishFacing(soft(e));
    return {
      label,
      denied: true,
      failure: null,
      facing: facing.msg,
      rawTechnical: facing.rawTechnical,
      hasTurkish: facing.hasTurkish,
    };
  }
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const fixture = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  const report = {
    scenario: 'wrong_testrun_live_denial',
    fixtureIds: {
      testRunId: fixture.testRunId,
      teamProjectId: fixture.teamProjectId,
      assignmentId: fixture.assignmentId,
    },
    checks: [],
    failures: [],
    rawTechnicalErrorsExposed: false,
    pass: false,
    writtenAt: new Date().toISOString(),
  };

  const customer = await auth(EMAIL, PASSWORD);
  const memberEmail =
    fixture.activeMemberEmail || 'phase11.active.member@cleanza.com.tr';
  let member;
  try {
    member = await auth(memberEmail, PASSWORD);
  } catch (_) {
    member = customer;
    report.notes = ['member_auth_fallback_customer'];
  }

  // Switch customer active run away from fixture (canonical callable).
  const newRun = await call(customer, 'startSuperTestRun', {
    scenarioType: 'discovery_parallel_project',
  });
  const wrongRunId = newRun.testRunId || newRun.activeSuperTestRunId;
  report.wrongRunId = wrongRunId;
  report.originalRunId = fixture.testRunId;
  if (!wrongRunId || wrongRunId === fixture.testRunId) {
    report.failures.push('failed_to_switch_active_run');
  }

  const teamProjectId = fixture.teamProjectId;
  const assignmentId = fixture.assignmentId;
  const milestoneId = fixture.milestoneId;
  const workPackageId = fixture.workPackageId;

  const attempts = [
    [
      'read_field_status',
      () =>
        call(member, 'updateTeamAssignmentFieldStatus', {
          teamProjectId,
          assignmentId,
          action: 'accept',
          testRunId: wrongRunId,
        }),
    ],
    [
      'evidence_mutation',
      () =>
        call(member, 'createTeamProjectEvidence', {
          teamProjectId,
          assignmentId,
          workPackageId,
          milestoneId,
          evidenceStage: 'before',
          evidenceType: 'photo',
          isTestMedia: true,
          downloadUrl: 'https://example.com/x.jpg',
          storagePath: 'supertest/x.jpg',
          testRunId: wrongRunId,
        }),
    ],
    [
      'correction_resubmit',
      () =>
        call(member, 'updateTeamAssignmentFieldStatus', {
          teamProjectId,
          assignmentId,
          action: 'complete',
          testRunId: wrongRunId,
        }),
    ],
    [
      'leader_approval',
      () =>
        call(customer, 'leaderReviewTeamAssignment', {
          teamProjectId,
          assignmentId,
          approve: true,
          customerVerbalApprovalConfirmed: true,
          qualityChecklist: {
            cleanliness: { required: true, passed: true },
          },
          testRunId: wrongRunId,
        }),
    ],
    [
      'otp_closure',
      () =>
        call(customer, 'customerApproveTeamMilestone', {
          teamProjectId,
          milestoneId,
          otp: '123456',
          testRunId: wrongRunId,
        }),
    ],
  ];

  for (const [label, fn] of attempts) {
    const r = await expectDenied(label, fn);
    report.checks.push(r);
    if (!r.denied) report.failures.push(r.failure);
    if (r.rawTechnical) {
      report.rawTechnicalErrorsExposed = true;
      report.failures.push(label + '_raw_technical');
    }
    const facing = String(r.facing || '');
    if (
      r.denied &&
      !facing.includes('TEST_RUN_MISMATCH') &&
      !facing.includes('aktif test çalıştırmasına ait değil')
    ) {
      report.failures.push(label + '_not_testrun_mismatch:' + facing.slice(0, 120));
    }
  }

  // Restore customer (+ member if possible) to fixture run via canonical repair.
  try {
    const restored = await call(customer, 'repairSuperTestRun', {
      testRunId: fixture.testRunId,
    });
    report.restoreAttempt = restored;
  } catch (e) {
    report.restoreError = soft(e);
  }
  try {
    await call(member, 'repairSuperTestRun', {
      testRunId: fixture.testRunId,
    });
  } catch (e) {
    report.memberRestore = soft(e);
  }

  report.readDenial = report.checks.find((c) => c.label === 'read_field_status');
  report.evidenceDenial = report.checks.find((c) => c.label === 'evidence_mutation');
  report.correctionDenial = report.checks.find(
    (c) => c.label === 'correction_resubmit',
  );
  report.leaderApprovalDenial = report.checks.find(
    (c) => c.label === 'leader_approval',
  );
  report.otpDenial = report.checks.find((c) => c.label === 'otp_closure');
  report.pass = report.failures.length === 0;

  fs.writeFileSync(
    path.join(OUT, 'wrong-testrun-denial.json'),
    JSON.stringify(report, null, 2),
  );
  console.log(
    JSON.stringify(
      { pass: report.pass, failures: report.failures, checks: report.checks },
      null,
      2,
    ),
  );
  process.exit(report.pass ? 0 : 2);
}

main().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
