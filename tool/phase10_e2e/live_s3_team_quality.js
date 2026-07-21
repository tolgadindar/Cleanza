/**
 * Phase 10 S3 — Team Quality live acceptance (canonical callables = UI path).
 * Run: node tool/phase10_e2e/live_s3_team_quality.js
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD =
  process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const MEMBER_PASSWORD =
  process.env.CLEANZA_PROVIDER2_PASSWORD || PASSWORD;
const OUT = path.resolve(__dirname, '../../.tool-results/phase10-live');
const FIXTURE_PATH = path.resolve(
  __dirname,
  '../../.tool-results/phase11-live/live4-fixture.json',
);

function loadFixture() {
  if (fs.existsSync(FIXTURE_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'));
    } catch (_) {}
  }
  return null;
}

const fixture = loadFixture();
const MEMBER_EMAIL =
  process.env.CLEANZA_TEAM_MEMBER_EMAIL ||
  process.env.CLEANZA_PROVIDER2_EMAIL ||
  fixture?.activeMemberEmail ||
  'phase11.active.member@cleanza.com.tr';
const STALE_TEAM_PROJECT = 'bJuFrRzAaLlT98c22GyJ';
const TEAM_ID =
  process.env.CLEANZA_PHASE07_TEAM_ID ||
  fixture?.teamId ||
  '1RE3Lma8z0mNjNjVBGrh';
const TEAM_PROJECT =
  process.env.CLEANZA_PHASE07_TEAM_PROJECT_ID ||
  process.env.CLEANZA_TEAM_PROJECT_ID ||
  fixture?.teamProjectId ||
  null;
const MILESTONE =
  process.env.CLEANZA_PHASE07_MILESTONE_ID ||
  process.env.CLEANZA_MILESTONE_ID ||
  fixture?.milestoneId ||
  null;
const WORK_PACKAGE =
  process.env.CLEANZA_PHASE07_WORK_PACKAGE_ID ||
  process.env.CLEANZA_WORK_PACKAGE_ID ||
  fixture?.workPackageId ||
  null;
const FIXTURE_MEMBER_UID =
  process.env.CLEANZA_TEAM_MEMBER_UID || fixture?.activeMemberId || null;
const FIXTURE_TEST_RUN_ID =
  process.env.CLEANZA_TEST_RUN_ID || fixture?.testRunId || null;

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
  if (f.arrayValue) {
    return (f.arrayValue.values || []).map((v) =>
      v.stringValue != null ? v.stringValue : v,
    );
  }
  return null;
}

function soft(e) {
  return String(e.message || e).slice(0, 280);
}

function patchJson(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify(body);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'PATCH',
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
          if (res.statusCode >= 400) {
            reject(new Error(String(raw).slice(0, 400)));
            return;
          }
          resolve(raw);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function patchUserTestRun(session, testRunId) {
  const mask =
    'updateMask.fieldPaths=activeSuperTestRunId&updateMask.fieldPaths=testRunId&updateMask.fieldPaths=updatedAt';
  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}?${mask}`,
    {
      fields: {
        activeSuperTestRunId: { stringValue: testRunId },
        testRunId: { stringValue: testRunId },
        updatedAt: { timestampValue: new Date().toISOString() },
      },
    },
    { Authorization: `Bearer ${session.token}` },
  );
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

async function readJob(session, jobId) {
  const r = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = (r.body && r.body.fields) || {};
  return {
    status: field(f, 'status'),
    assignedTeamMemberId: field(f, 'assignedTeamMemberId'),
    addressViewerUids: field(f, 'addressViewerUids') || [],
    operationalAddressRevoked: field(f, 'operationalAddressRevoked'),
    addressLocked: field(f, 'addressLocked'),
    testRunId: field(f, 'testRunId'),
    isTestData: field(f, 'isTestData'),
  };
}

async function readAssignment(session, teamProjectId, assignmentId) {
  const r = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/teamProjects/${teamProjectId}/assignments/${assignmentId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = (r.body && r.body.fields) || {};
  return {
    status: r.status,
    assignmentStatus: field(f, 'assignmentStatus'),
    memberId: field(f, 'memberId'),
    acceptedAt: field(f, 'acceptedAt'),
    startedAt: field(f, 'startedAt'),
    completedAt: field(f, 'completedAt'),
    leaderApprovedAt: field(f, 'leaderApprovedAt'),
  };
}

async function acceptLegal(session, documentType, ctx) {
  const gen = await call(session, 'generateLegalDocumentInstance', {
    documentType,
    isTestData: true,
    testRunId: ctx.testRunId,
    transactionType: ctx.transactionType,
    protectedActionKey: ctx.actionKey,
    workspace: ctx.workspace || 'team',
    actorKey: ctx.actorKey,
    projectId: ctx.projectId,
    parentJobId: ctx.parentJobId,
    teamProjectId: ctx.teamProjectId,
    assignmentId: ctx.assignmentId,
    milestoneId: ctx.milestoneId,
    scope: {
      jobId: ctx.parentJobId,
      projectId: ctx.parentJobId,
      teamProjectId: ctx.teamProjectId,
      assignmentId: ctx.assignmentId || null,
      milestoneId: ctx.milestoneId || null,
      teamId: ctx.teamId || null,
    },
    requiredPartyUserIds: [session.uid],
    partyRoleByUserId: { [session.uid]: ctx.partyRole || 'customer' },
    placeholderData: {
      'customer.fullName': 'Süper Test Müşteri',
      'provider.fullName': 'Süper Test Üye',
      'team.legalPartyName': 'Cleanza Süper Test Ekibi',
      'user.fullName': 'Süper Test',
      'project.projectId': ctx.parentJobId,
      'workPackage.title': 'Phase 10 S3',
      'offer.customerTotal': '5000',
      contractDate: new Date().toISOString().slice(0, 10),
    },
    customerId: session.uid,
    providerId: session.uid,
  });
  if (gen.documentInstanceId && gen.documentHash) {
    await call(session, 'acceptLegalDocument', {
      documentInstanceId: gen.documentInstanceId,
      documentHash: gen.documentHash,
      action: 'accept',
    });
  }
  return gen;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    scenario: 'S3_team_quality',
    notes: [],
    failures: [],
    pass: false,
    writtenAt: new Date().toISOString(),
    fixturePath: fs.existsSync(FIXTURE_PATH) ? FIXTURE_PATH : null,
  };

  if (!TEAM_PROJECT || !MILESTONE || !WORK_PACKAGE) {
    report.failures.push(
      'missing_fresh_fixture: set CLEANZA_PHASE11_LIVE4=1 and run bootstrap_fresh_team_project.js',
    );
    fs.writeFileSync(
      path.join(OUT, 'live-s3-team-quality.json'),
      JSON.stringify(report, null, 2),
    );
    console.error('FAIL', report.failures.join('; '));
    process.exit(2);
  }
  if (
    TEAM_PROJECT === STALE_TEAM_PROJECT &&
    process.env.CLEANZA_ALLOW_STALE_LIVE4 !== '1'
  ) {
    report.failures.push(
      'stale_team_project_blocked:' +
        STALE_TEAM_PROJECT +
        ' (completed assignment immutability)',
    );
    fs.writeFileSync(
      path.join(OUT, 'live-s3-team-quality.json'),
      JSON.stringify(report, null, 2),
    );
    console.error('FAIL', report.failures.join('; '));
    process.exit(2);
  }

  const customer = await auth(EMAIL, PASSWORD);
  const userDocEarly = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${customer.uid}`,
    { Authorization: `Bearer ${customer.token}` },
  );
  const testRunId =
    FIXTURE_TEST_RUN_ID ||
    field((userDocEarly.body && userDocEarly.body.fields) || {}, 'activeSuperTestRunId') ||
    field((userDocEarly.body && userDocEarly.body.fields) || {}, 'activeTestRunId') ||
    `phase10_s3_${Date.now()}`;
  report.testRunId = testRunId;
  report.fixture = fixture || null;

  // Prefer fixture member from fresh bootstrap; avoid forceReassign on completed work.
  let member;
  if (FIXTURE_MEMBER_UID) {
    report.notes.push('fixture_member_uid:' + FIXTURE_MEMBER_UID);
  }
  try {
    member = await auth(MEMBER_EMAIL, MEMBER_PASSWORD);
  } catch (_) {
    try {
      await call(customer, 'seedSimpleTestAccounts', {});
      member = await auth(MEMBER_EMAIL, MEMBER_PASSWORD);
    } catch (_) {
      // Ephemeral provider + membership; if legal/super-test gates block, fall back.
      const email = `phase10.member.${Date.now()}@cleanza.com.tr`;
      const signed = await postJson(
        `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${readApiKey()}`,
        { email, password: PASSWORD, returnSecureToken: true },
      );
      member = { uid: signed.localId, token: signed.idToken, email };
      try {
        await postJson(
          `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users?documentId=${member.uid}`,
          {
            fields: {
              uid: { stringValue: member.uid },
              email: { stringValue: email },
              isProvider: { booleanValue: true },
              providerStatus: { stringValue: 'approved' },
              documentsApproved: { booleanValue: true },
              trainingCompleted: { booleanValue: true },
              city: { stringValue: 'İzmir' },
              isTestAccount: { booleanValue: true },
              isSuperTestAccount: { booleanValue: true },
              isTestData: { booleanValue: true },
              testRunId: { stringValue: testRunId },
              activeSuperTestRunId: { stringValue: testRunId },
              activeTestPersona: { stringValue: 'team_member' },
              createdAt: { timestampValue: new Date().toISOString() },
            },
          },
          { Authorization: `Bearer ${member.token}` },
        );
      } catch (eUser) {
        report.notes.push('ephemeral_user_write:' + soft(eUser));
      }
      report.notes.push('ephemeral_member:' + email);
      try {
        await call(customer, 'updateTeamRecruitmentStatus', {
          teamId: TEAM_ID,
          recruitmentStatus: 'recruiting_both',
        });
        const req = await call(member, 'submitTeamMembershipRequest', {
          teamId: TEAM_ID,
          requestedRole: 'active_member',
          intro: 'Phase10 S3 member',
        });
        if (req.requestId) {
          await call(customer, 'resolveTeamMembershipRequest', {
            teamId: TEAM_ID,
            requestId: req.requestId,
            decision: 'accept',
          });
        }
      } catch (eInvite) {
        report.notes.push('invite_soft:' + soft(eInvite));
        try {
          await call(customer, 'inviteTeamMember', {
            teamId: TEAM_ID,
            email,
            role: 'active_member',
          });
        } catch (e2) {
          report.notes.push('invite2_soft:' + soft(e2));
        }
      }
    }
  }
  report.actors = {
    customer: customer.uid,
    teamLeader: customer.uid,
    teamMember: member.uid,
  };
  report.teamId = TEAM_ID;
  report.teamProjectId = TEAM_PROJECT;
  report.milestoneId = MILESTONE;
  report.workPackageId = WORK_PACKAGE;

  // Ensure assignment exists for fixture member (no forceReassign — immutability preserved)
  let assignmentId = fixture?.assignmentId || null;
  if (!assignmentId) {
    try {
      const asg = await call(customer, 'assignTeamProjectMember', {
        teamProjectId: TEAM_PROJECT,
        milestoneId: MILESTONE,
        workPackageId: WORK_PACKAGE,
        memberId: member.uid,
        replaceExisting: false,
      });
      assignmentId = asg.assignmentId || asg.id;
      report.notes.push('assign:' + JSON.stringify(asg).slice(0, 160));
    } catch (e) {
      report.notes.push('assign_soft:' + soft(e));
    }
  } else {
    report.notes.push('fixture_assignment:' + assignmentId);
  }

  // Discover existing assignment for this milestone / work package
  const list = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/teamProjects/${TEAM_PROJECT}/assignments`,
    { Authorization: `Bearer ${customer.token}` },
  );
  const docs = (list.body && list.body.documents) || [];
  const isActive = (d) => {
    const st = field(d.fields || {}, 'assignmentStatus');
    return st !== 'replaced' && st !== 'cancelled' && st !== 'rejected';
  };
  let existing = docs.find((d) => {
    const f = d.fields || {};
    return (
      isActive(d) &&
      field(f, 'memberId') === member.uid &&
      (field(f, 'milestoneId') === MILESTONE ||
        field(f, 'workPackageId') === WORK_PACKAGE)
    );
  });
  if (!existing) {
    existing = docs.find((d) => {
      const f = d.fields || {};
      return (
        isActive(d) &&
        (field(f, 'milestoneId') === MILESTONE ||
          field(f, 'workPackageId') === WORK_PACKAGE)
      );
    });
  }
  if (existing) {
    assignmentId = existing.name.split('/').pop();
    const assignedUid = field(existing.fields || {}, 'memberId');
    report.notes.push(
      'found_assignment:' +
        assignmentId +
        ':member:' +
        assignedUid +
        ':status:' +
        field(existing.fields || {}, 'assignmentStatus'),
    );
    if (assignedUid && assignedUid !== member.uid) {
      report.failures.push(
        'assignment_locked_to_other_member:' + assignedUid,
      );
      report.notes.push('reassign_blocked_immutability');
    }
  }

  if (!assignmentId) {
    report.failures.push('no_assignment_id');
    fs.writeFileSync(
      path.join(OUT, 'live-s3-team-quality.json'),
      JSON.stringify(report, null, 2),
    );
    process.exit(1);
  }
  report.assignmentId = assignmentId;
  if (report.failures.some((f) => String(f).startsWith('assignment_locked'))) {
    fs.writeFileSync(
      path.join(OUT, 'live-s3-team-quality.json'),
      JSON.stringify(report, null, 2),
    );
    process.exit(1);
  }

  // Wrong actor denial: customer cannot complete as member
  try {
    await call(customer, 'updateTeamAssignmentFieldStatus', {
      teamProjectId: TEAM_PROJECT,
      assignmentId,
      action: 'en_route',
    });
    report.failures.push('wrong_actor_en_route_allowed');
  } catch (e) {
    report.notes.push('wrong_actor_denied:' + soft(e));
  }

  // Wrong testRunId denial: member with mismatched activeSuperTestRunId
  try {
    await call(customer, 'startSuperTestRun', {
      scenarioType: 'discovery_parallel_project',
    });
    const wrong = await call(customer, 'startSuperTestRun', {
      scenarioType: 'normal_job',
    });
    const wrongId = wrong.testRunId || wrong.activeSuperTestRunId;
    try {
      await call(member, 'repairSuperTestRun', { testRunId: wrongId });
    } catch (_) {}
    await call(member, 'updateTeamAssignmentFieldStatus', {
      teamProjectId: TEAM_PROJECT,
      assignmentId,
      action: 'accept',
    });
    report.failures.push('wrong_testrun_accept_allowed');
  } catch (e) {
    report.notes.push('wrong_testrun_denied:' + soft(e));
  } finally {
    try {
      await call(customer, 'repairSuperTestRun', { testRunId });
      await call(member, 'repairSuperTestRun', { testRunId });
    } catch (eRestore) {
      report.notes.push('restore_testrun_soft:' + soft(eRestore));
    }
  }

  // Legal for assignment accept
  await acceptLegal(member, 'team_member_framework_agreement', {
    testRunId,
    transactionType: 'team_assignment_accept',
    actionKey: 'team_assignment_accept',
    actorKey: 'supertest:team_member',
    projectId: WORK_PACKAGE,
    parentJobId: WORK_PACKAGE,
    teamProjectId: TEAM_PROJECT,
    assignmentId,
    milestoneId: MILESTONE,
    teamId: TEAM_ID,
    partyRole: 'team_member',
  });
  await acceptLegal(member, 'confirmed_roster_acceptance', {
    testRunId,
    transactionType: 'team_assignment_accept',
    actionKey: 'team_assignment_accept',
    actorKey: 'supertest:team_member',
    projectId: WORK_PACKAGE,
    parentJobId: WORK_PACKAGE,
    teamProjectId: TEAM_PROJECT,
    assignmentId,
    milestoneId: MILESTONE,
    teamId: TEAM_ID,
    partyRole: 'team_member',
  });
  await acceptLegal(member, 'work_order', {
    testRunId,
    transactionType: 'team_assignment_accept',
    actionKey: 'team_assignment_accept',
    actorKey: 'supertest:team_member',
    projectId: WORK_PACKAGE,
    parentJobId: WORK_PACKAGE,
    teamProjectId: TEAM_PROJECT,
    assignmentId,
    milestoneId: MILESTONE,
    teamId: TEAM_ID,
    partyRole: 'team_member',
  });

  const actions = ['accept', 'en_route', 'arrived', 'start'];
  for (const action of actions) {
    try {
      const r = await call(member, 'updateTeamAssignmentFieldStatus', {
        teamProjectId: TEAM_PROJECT,
        assignmentId,
        action,
      });
      report.notes.push('action_' + action + ':' + (r.idempotent ? 'idem' : 'ok'));
    } catch (e) {
      report.notes.push('action_' + action + '_err:' + soft(e));
      report.failures.push('action_' + action + '_failed');
    }
  }

  // Refresh recovery: re-read assignment/job
  const jobMid = await readJob(member, WORK_PACKAGE);
  report.refreshState = jobMid;
  report.notes.push('refresh_job_status:' + jobMid.status);

  // Evidence before/after (must follow successful start)
  let evBefore;
  let evAfter;
  try {
    evBefore = await call(member, 'createTeamProjectEvidence', {
      teamProjectId: TEAM_PROJECT,
      milestoneId: MILESTONE,
      assignmentId,
      workPackageId: WORK_PACKAGE,
      evidenceStage: 'before',
      isTestMedia: true,
    });
    const evBefore2 = await call(member, 'createTeamProjectEvidence', {
      teamProjectId: TEAM_PROJECT,
      milestoneId: MILESTONE,
      assignmentId,
      workPackageId: WORK_PACKAGE,
      evidenceStage: 'before',
      isTestMedia: true,
    });
    report.notes.push('evidence_before_idempotent:' + !!evBefore2.idempotent);

    evAfter = await call(member, 'createTeamProjectEvidence', {
      teamProjectId: TEAM_PROJECT,
      milestoneId: MILESTONE,
      assignmentId,
      workPackageId: WORK_PACKAGE,
      evidenceStage: 'after',
      isTestMedia: true,
    });
    report.evidenceIds = [evBefore.evidenceId, evAfter.evidenceId];
  } catch (e) {
    report.failures.push('evidence_failed:' + soft(e));
    fs.writeFileSync(
      path.join(OUT, 'live-s3-team-quality.json'),
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify({ pass: false, failures: report.failures, notes: report.notes }, null, 2));
    process.exit(1);
  }

  // Bitirdim — must not be final closure
  let completed;
  try {
    completed = await call(member, 'updateTeamAssignmentFieldStatus', {
      teamProjectId: TEAM_PROJECT,
      assignmentId,
      action: 'complete',
    });
    report.afterBitirdim = completed;
    const completeDup = await call(member, 'updateTeamAssignmentFieldStatus', {
      teamProjectId: TEAM_PROJECT,
      assignmentId,
      action: 'complete',
    });
    report.notes.push('complete_retry_idempotent:' + !!completeDup.idempotent);
  } catch (e) {
    report.failures.push('complete_failed:' + soft(e));
  }

  const asgAfterComplete = await readAssignment(
    customer,
    TEAM_PROJECT,
    assignmentId,
  );
  report.assignmentAfterComplete = asgAfterComplete;
  report.notes.push(
    'assignment_after_complete:' + JSON.stringify(asgAfterComplete),
  );
  if (asgAfterComplete.assignmentStatus !== 'completed') {
    report.failures.push(
      'bitirdim_not_completed:' + asgAfterComplete.assignmentStatus,
    );
    fs.writeFileSync(
      path.join(OUT, 'live-s3-team-quality.json'),
      JSON.stringify(report, null, 2),
    );
    console.log(
      JSON.stringify(
        { pass: false, failures: report.failures, notes: report.notes },
        null,
        2,
      ),
    );
    process.exit(1);
  }

  // Early customer OTP denied
  try {
    await call(customer, 'customerApproveTeamMilestone', {
      teamProjectId: TEAM_PROJECT,
      milestoneId: MILESTONE,
      otp: '123456',
    });
    report.failures.push('early_otp_allowed');
  } catch (e) {
    report.notes.push('early_otp_denied:' + soft(e));
  }

  // Unauthorized member cannot leader-approve
  try {
    await call(member, 'leaderReviewTeamAssignment', {
      teamProjectId: TEAM_PROJECT,
      assignmentId,
      approve: true,
      customerVerbalApprovalConfirmed: true,
      qualityChecklist: { cleanliness: { required: true, passed: true } },
    });
    report.failures.push('member_leader_approve_allowed');
  } catch (e) {
    report.notes.push('member_cannot_leader_approve:' + soft(e));
  }

  // Leader correction branch
  try {
    await acceptLegal(customer, 'team_owner_framework_agreement', {
      testRunId,
      transactionType: 'team_leader_review',
      actionKey: 'team_leader_review',
      actorKey: 'supertest:team_owner',
      projectId: WORK_PACKAGE,
      parentJobId: WORK_PACKAGE,
      teamProjectId: TEAM_PROJECT,
      assignmentId,
      milestoneId: MILESTONE,
      teamId: TEAM_ID,
      partyRole: 'team_leader',
    });
    await acceptLegal(customer, 'final_delivery_record', {
      testRunId,
      transactionType: 'team_leader_review',
      actionKey: 'team_leader_review',
      actorKey: 'supertest:team_owner',
      projectId: WORK_PACKAGE,
      parentJobId: WORK_PACKAGE,
      teamProjectId: TEAM_PROJECT,
      assignmentId,
      milestoneId: MILESTONE,
      teamId: TEAM_ID,
      partyRole: 'team_leader',
    });

    const corr = await call(customer, 'leaderReviewTeamAssignment', {
      teamProjectId: TEAM_PROJECT,
      assignmentId,
      approve: false,
      reason: 'Eksik köşe temizliği',
    });
    report.correction = corr;
    // After correction, assignment returns to in_progress — retry must not
    // re-open another correction while already in correction state.
    try {
      const corrDup = await call(customer, 'leaderReviewTeamAssignment', {
        teamProjectId: TEAM_PROJECT,
        assignmentId,
        approve: false,
        reason: 'Eksik köşe temizliği',
      });
      report.notes.push(
        'correction_retry:' + JSON.stringify(corrDup).slice(0, 100),
      );
    } catch (eDup) {
      report.notes.push('correction_retry_denied:' + soft(eDup));
    }
  } catch (e) {
    report.failures.push('correction_branch_failed:' + soft(e));
    fs.writeFileSync(
      path.join(OUT, 'live-s3-team-quality.json'),
      JSON.stringify(report, null, 2),
    );
    console.log(
      JSON.stringify(
        { pass: false, failures: report.failures, notes: report.notes },
        null,
        2,
      ),
    );
    process.exit(1);
  }

  // Member resubmits: evidence + complete again
  try {
    await call(member, 'createTeamProjectEvidence', {
      teamProjectId: TEAM_PROJECT,
      milestoneId: MILESTONE,
      assignmentId,
      workPackageId: WORK_PACKAGE,
      evidenceStage: 'after',
      isTestMedia: true,
      note: 'correction_resubmit',
    });
    await call(member, 'updateTeamAssignmentFieldStatus', {
      teamProjectId: TEAM_PROJECT,
      assignmentId,
      action: 'complete',
    });
    report.notes.push('correction_resubmit_complete:ok');
  } catch (e) {
    report.failures.push('correction_resubmit_failed:' + soft(e));
  }

  // Leader approve
  try {
    const approve = await call(customer, 'leaderReviewTeamAssignment', {
      teamProjectId: TEAM_PROJECT,
      assignmentId,
      approve: true,
      customerVerbalApprovalConfirmed: true,
      isLeaderSelfReview: false,
      qualityChecklist: {
        cleanliness: { required: true, passed: true },
        safety: { required: true, passed: true },
        completeness: { required: true, passed: true },
      },
      reviewNotes: 'Phase 10 S3 approve',
    });
    report.leaderApprove = approve;
    const approveDup = await call(customer, 'leaderReviewTeamAssignment', {
      teamProjectId: TEAM_PROJECT,
      assignmentId,
      approve: true,
      customerVerbalApprovalConfirmed: true,
      qualityChecklist: {
        cleanliness: { required: true, passed: true },
        safety: { required: true, passed: true },
        completeness: { required: true, passed: true },
      },
    });
    report.notes.push('leader_approve_idempotent:' + !!approveDup.idempotent);
  } catch (e) {
    report.failures.push('leader_approve_failed:' + soft(e));
    fs.writeFileSync(
      path.join(OUT, 'live-s3-team-quality.json'),
      JSON.stringify(report, null, 2),
    );
    console.log(
      JSON.stringify(
        { pass: false, failures: report.failures, notes: report.notes },
        null,
        2,
      ),
    );
    process.exit(1);
  }

  // Customer OTP once
  let otp;
  try {
    otp = await call(customer, 'customerApproveTeamMilestone', {
      teamProjectId: TEAM_PROJECT,
      milestoneId: MILESTONE,
      otp: '123456',
    });
    report.otp = otp;
    try {
      await call(customer, 'customerApproveTeamMilestone', {
        teamProjectId: TEAM_PROJECT,
        milestoneId: MILESTONE,
        otp: '123456',
      });
      report.failures.push('duplicate_otp_allowed');
    } catch (e) {
      report.notes.push('duplicate_otp_denied:' + soft(e));
    }
  } catch (e) {
    report.failures.push('otp_failed:' + soft(e));
    fs.writeFileSync(
      path.join(OUT, 'live-s3-team-quality.json'),
      JSON.stringify(report, null, 2),
    );
    console.log(
      JSON.stringify(
        { pass: false, failures: report.failures, notes: report.notes },
        null,
        2,
      ),
    );
    process.exit(1);
  }

  const jobAfter = await readJob(customer, WORK_PACKAGE);
  report.finalJob = jobAfter;
  const fdId = otp.finalDeliveryId || `fd_team_${TEAM_PROJECT}_${MILESTONE}`;
  const fd = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/finalDeliveries/${fdId}`,
    { Authorization: `Bearer ${customer.token}` },
  );
  report.finalDelivery = {
    id: fdId,
    exists: fd.status === 200,
  };

  const memberSeesAddress =
    Array.isArray(jobAfter.addressViewerUids) &&
    jobAfter.addressViewerUids.includes(member.uid);
  const leaderSeesAddress =
    Array.isArray(jobAfter.addressViewerUids) &&
    jobAfter.addressViewerUids.includes(customer.uid);
  report.postClosureMemberAddress = memberSeesAddress;
  report.postClosureLeaderAddress = leaderSeesAddress;

  if (!report.finalDelivery.exists) report.failures.push('final_delivery_missing');
  if (memberSeesAddress) report.failures.push('member_address_not_revoked');
  if (leaderSeesAddress) report.failures.push('leader_address_not_revoked');
  if (otp.ok !== true && !otp.progressPercent && !otp.finalDeliveryId) {
    report.failures.push('otp_not_ok');
  }

  report.pass = report.failures.length === 0;
  fs.writeFileSync(
    path.join(OUT, 'live-s3-team-quality.json'),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify({ pass: report.pass, failures: report.failures }, null, 2));
  process.exit(report.pass ? 0 : 1);
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    try {
      const OUT = path.resolve(__dirname, '../../.tool-results/phase10-live');
      fs.mkdirSync(OUT, { recursive: true });
      fs.writeFileSync(
        path.join(OUT, 'live-s3-team-quality.json'),
        JSON.stringify(
          {
            scenario: 'S3_team_quality',
            pass: false,
            crash: String(e && e.message ? e.message : e).slice(0, 500),
            writtenAt: new Date().toISOString(),
          },
          null,
          2,
        ),
      );
    } catch (_) {}
    process.exit(1);
  });
}
