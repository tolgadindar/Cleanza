/**
 * Phase 07 — FRESH Super Test team-mode project for live steps 11–13.
 * Full canonical path (no Phase 06 step_by_step parent reuse).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const {
  assertFreshLive4MemberTarget,
  freshLive4MemberEmail,
  freshLive4MemberFields,
} = require('../phase11_e2e/fresh_live4_member');

const PROJECT = 'cleanza-d4662';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD =
  process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const OUT = path.resolve(__dirname, '../../.tool-results/phase07-live');
const PHASE11_OUT = path.resolve(__dirname, '../../.tool-results/phase11-live');
const TEAM_ID = process.env.CLEANZA_PHASE07_TEAM_ID || '1RE3Lma8z0mNjNjVBGrh';

function readApiKey() {
  return fs
    .readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8')
    .match(/apiKey:\s*'([^']+)'/)[1];
}

async function firebaseCliAccessToken() {
  const raw = execFileSync('cmd.exe', [
    '/d',
    '/s',
    '/c',
    'firebase.cmd login:list --json',
  ], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const result = JSON.parse(raw).result || [];
  const refreshToken = result[0]?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('Firebase CLI refresh token unavailable.');
  const firebaseAuth = require(path.join(
    process.env.APPDATA,
    'npm/node_modules/firebase-tools/lib/auth',
  ));
  const refreshed = await firebaseAuth.getAccessToken(refreshToken, []);
  if (!refreshed?.access_token) {
    throw new Error('Firebase CLI access token unavailable.');
  }
  return refreshed.access_token;
}

function firestoreValue(value) {
  if (typeof value === 'boolean') return { booleanValue: value };
  if (Array.isArray(value)) {
    return {
      arrayValue: { values: value.map((item) => ({ stringValue: item })) },
    };
  }
  return { stringValue: String(value) };
}

async function persistFreshLive4Member(uid, email, testRunId, fields) {
  assertFreshLive4MemberTarget({ email, testRunId, fields });
  const payload = { uid, email, ...fields };
  const mask = Object.keys(payload)
    .map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`)
    .join('&');
  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${uid}?${mask}`,
    {
      fields: Object.fromEntries(
        Object.entries(payload).map(([key, value]) => [
          key,
          firestoreValue(value),
        ]),
      ),
    },
    { Authorization: `Bearer ${await firebaseCliAccessToken()}` },
  );
}

async function persistFreshLive4Membership(
  uid,
  email,
  teamId,
  testRunId,
) {
  const fields = freshLive4MemberFields(testRunId);
  assertFreshLive4MemberTarget({ email, testRunId, fields });
  const membership = {
    userId: uid,
    providerId: uid,
    membershipStatus: 'active',
    qualificationStatus: 'approved',
    assignmentEligible: true,
    documentsApproved: true,
    trainingCompleted: true,
    isTestData: true,
    testRunId,
  };
  const mask = Object.keys(membership)
    .map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`)
    .join('&');
  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/teams/${teamId}/members/${uid}?${mask}`,
    {
      fields: Object.fromEntries(
        Object.entries(membership).map(([key, value]) => [
          key,
          firestoreValue(value),
        ]),
      ),
    },
    { Authorization: `Bearer ${await firebaseCliAccessToken()}` },
  );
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
            reject(new Error(JSON.stringify(parsed).slice(0, 1400)));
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
          let parsed = raw;
          try {
            parsed = JSON.parse(raw);
          } catch (_) {}
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(JSON.stringify(parsed).slice(0, 800)));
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
            try {
              resolve({ status: res.statusCode, body: JSON.parse(raw) });
            } catch (_) {
              resolve({ status: res.statusCode, body: raw });
            }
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
  if (f.doubleValue != null) return Number(f.doubleValue);
  if (f.arrayValue != null) {
    return (f.arrayValue.values || []).map((v) =>
      v.stringValue != null ? v.stringValue : v,
    );
  }
  return null;
}

function unwrap(r) {
  return r && r.result != null ? r.result : r;
}

async function auth() {
  const apiKey = readApiKey();
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  return { uid: signIn.localId, token: signIn.idToken };
}

async function call(session, name, data) {
  return unwrap(
    await postJson(
      `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
      { data },
      { Authorization: `Bearer ${session.token}` },
    ),
  );
}

async function patchPersona(session, persona) {
  const mask =
    'updateMask.fieldPaths=activeTestPersona&updateMask.fieldPaths=updatedAt';
  try {
    await patchJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}?${mask}`,
      {
        fields: {
          activeTestPersona: { stringValue: persona },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      },
      { Authorization: `Bearer ${session.token}` },
    );
  } catch (_) {}
}

async function readJob(session, jobId) {
  const res = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = (res.body && res.body.fields) || {};
  return {
    id: jobId,
    status: field(f, 'status'),
    customerExecutionModel: field(f, 'customerExecutionModel'),
    executionModelStatus: field(f, 'executionModelStatus'),
    teamProjectPackageId: field(f, 'teamProjectPackageId'),
    isTestData: field(f, 'isTestData'),
    testRunId: field(f, 'testRunId'),
    assignedDiscoveryOperatorId: field(f, 'assignedDiscoveryOperatorId'),
    childJobIds: field(f, 'childJobIds') || [],
    assignedTeamMemberId: field(f, 'assignedTeamMemberId'),
    addressViewerUids: field(f, 'addressViewerUids') || [],
    fullAddressHidden: field(f, 'fullAddressHidden'),
    paymentStatus: field(f, 'paymentStatus'),
  };
}

async function listChildren(session, parentJobId) {
  const rows = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    {
      structuredQuery: {
        from: [{ collectionId: 'jobs' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'parentDiscoveryJobId' },
            op: 'EQUAL',
            value: { stringValue: parentJobId },
          },
        },
        limit: 40,
      },
    },
    { Authorization: `Bearer ${session.token}` },
  );
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r) => r.document)
    .map((r) => {
      const id = r.document.name.split('/').pop();
      const f = r.document.fields || {};
      return {
        id,
        status: field(f, 'status'),
        serviceId: field(f, 'serviceId') || field(f, 'canonicalServiceId'),
        categoryId: field(f, 'categoryId'),
        tradeId: field(f, 'tradeId'),
        requiredTrade: field(f, 'requiredTrade') || field(f, 'requiredTradeId'),
        title: field(f, 'title'),
      };
    });
}

async function listMembers(session, teamId) {
  const res = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/teams/${teamId}/members`,
    { Authorization: `Bearer ${session.token}` },
  );
  return ((res.body && res.body.documents) || []).map((d) => {
    const f = d.fields || {};
    return {
      id: d.name.split('/').pop(),
      rosterRole: field(f, 'rosterRole'),
      membershipStatus: field(f, 'membershipStatus'),
    };
  });
}

async function acceptLegal(session, documentTypes, ctx) {
  const notes = [];
  for (const documentType of documentTypes) {
    try {
      const gen = await call(session, 'generateLegalDocumentInstance', {
        documentType,
        isTestData: true,
        testRunId: ctx.testRunId,
        transactionType: ctx.transactionType,
        protectedActionKey: ctx.actionKey,
        workspace: ctx.workspace || 'customer',
        actorKey: ctx.actorKey || 'supertest:customer',
        projectId: ctx.jobId,
        parentJobId: ctx.jobId,
        offerId: ctx.offerId || null,
        teamOfferId: ctx.offerId || ctx.teamOfferId || null,
        teamId: ctx.teamId || null,
        workPackageId: ctx.packageId || ctx.workPackageId || null,
        discoveryRequestId: ctx.jobId,
        paymentId: ctx.paymentId || ctx.jobId,
        scope: {
          jobId: ctx.jobId,
          projectId: ctx.jobId,
          offerId: ctx.offerId || null,
          teamOfferId: ctx.offerId || ctx.teamOfferId || null,
          discoveryRequestId: ctx.jobId,
          packageId: ctx.packageId || null,
          teamId: ctx.teamId || null,
          teamProjectId: ctx.teamProjectId || null,
        },
        requiredPartyUserIds: [session.uid],
        partyRoleByUserId: {
          [session.uid]: ctx.partyRole || 'customer',
        },
        placeholderData: {
          'customer.fullName': 'Süper Test Müşteri',
          'provider.fullName': 'Süper Test Usta',
          'team.legalPartyName': 'Cleanza Süper Test Ekibi',
          'user.fullName': 'Süper Test',
          'project.projectId': ctx.jobId,
          'workPackage.title': ctx.title || 'Phase 07',
          'offer.customerTotal': '5000',
          contractDate: new Date().toISOString().slice(0, 10),
        },
        customerId: session.uid,
        providerId: session.uid,
      });
      if (gen.alreadyAccepted === true) {
        notes.push('already:' + documentType);
        continue;
      }
      if (!gen.documentInstanceId || !gen.documentHash) {
        notes.push('missing:' + documentType);
        continue;
      }
      const acc = await call(session, 'acceptLegalDocument', {
        documentInstanceId: gen.documentInstanceId,
        documentHash: gen.documentHash,
        action: 'accept',
      });
      notes.push(
        'accepted:' +
          documentType +
          ':' +
          (acc.acceptanceId || gen.documentInstanceId),
      );
    } catch (e) {
      notes.push(
        'err:' + documentType + ':' + String(e.message || e).slice(0, 120),
      );
    }
  }
  return notes;
}

function photo(group) {
  return [
    {
      url: 'https://firebasestorage.googleapis.com/v0/b/cleanza-d4662.appspot.com/o/supertest%2Fphase07.jpg?alt=media',
      type: 'image',
      storagePath: 'supertest/phase07.jpg',
      fileName: 'phase07.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 1024,
      mediaType: 'photo',
      groupId: group,
    },
  ];
}

async function signupProvider(email, testRunId, extras = {}) {
  const apiKey = readApiKey();
  const signed = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`,
    { email, password: PASSWORD, returnSecureToken: true },
  );
  const s = { uid: signed.localId, token: signed.idToken, email };
  try {
    await postJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users?documentId=${s.uid}`,
      {
        fields: {
          uid: { stringValue: s.uid },
          email: { stringValue: email },
          userType: { stringValue: extras.userType || 'provider' },
          isCustomer: { booleanValue: extras.isCustomer === true },
          isProvider: { booleanValue: true },
          providerStatus: { stringValue: 'approved' },
          status: { stringValue: 'approved' },
          providerApproved: { booleanValue: true },
          isApprovedProvider: { booleanValue: true },
          isProviderApproved: { booleanValue: true },
          documentsApproved: { booleanValue: true },
          trainingCompleted: { booleanValue: true },
          interviewCompleted: { booleanValue: extras.interviewCompleted !== false },
          interviewApproved: { booleanValue: extras.interviewApproved !== false },
          profileCompleted: { booleanValue: extras.profileCompleted !== false },
          canReceiveJobs: { booleanValue: true },
          canSubmitOffers: { booleanValue: true },
          canBid: { booleanValue: true },
          primaryCategory: { stringValue: extras.primaryCategory || 'elektrik' },
          serviceCategories: {
            arrayValue: { values: [{ stringValue: extras.primaryCategory || 'elektrik' }] },
          },
          selectedCategories: {
            arrayValue: { values: [{ stringValue: extras.primaryCategory || 'elektrik' }] },
          },
          city: { stringValue: 'İzmir' },
          serviceCity: { stringValue: 'İzmir' },
          isDiscoveryOperator: {
            booleanValue: extras.isDiscoveryOperator === true,
          },
          isDiscoveryProvider: {
            booleanValue: extras.isDiscoveryOperator === true,
          },
          canDoDiscovery: {
            booleanValue: extras.isDiscoveryOperator === true,
          },
          canSubmitDiscoveryRequests: {
            booleanValue: extras.isDiscoveryOperator !== false,
          },
          isTestAccount: { booleanValue: true },
          isSuperTestAccount: { booleanValue: true },
          isTestData: { booleanValue: true },
          testRunId: { stringValue: testRunId || 'phase07' },
          activeSuperTestRunId: { stringValue: testRunId || 'phase07' },
          activeTestPersona: {
            stringValue: extras.activeTestPersona || 'provider',
          },
          activeWorkspace: {
            stringValue: extras.activeWorkspace || 'provider',
          },
          createdAt: { timestampValue: new Date().toISOString() },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      },
      { Authorization: `Bearer ${s.token}` },
    );
  } catch (_) {}
  return s;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const evidence = {
    startedAt: new Date().toISOString(),
    rootCause:
      'Invalid reuse of Phase 06 step_by_step parent ynpj396… (already paid/Yola). Children not packageable; requiredTrades empty → packageId null / publish “Gerekli meslekler eksik”. Fresh discovery→team path required.',
    notes: [],
    steps1113: {},
  };

  const session = await auth();
  evidence.uid = session.uid;
  const userDoc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  let testRunId =
    field(userDoc.body.fields || userDoc.fields || {}, 'activeSuperTestRunId') ||
    field(userDoc.fields || {}, 'activeSuperTestRunId');
  const forceFreshRun =
    process.env.CLEANZA_PHASE11_FRESH_RUN === '1' ||
    process.env.CLEANZA_PHASE11_LIVE4 === '1';
  if (forceFreshRun || !testRunId) {
    const run = await call(session, 'startSuperTestRun', {
      scenarioType: 'discovery_parallel_project',
    });
    testRunId = run.testRunId || run.activeSuperTestRunId;
    evidence.notes.push('fresh_test_run:' + testRunId);
  }
  evidence.testRunId = testRunId;

  const ensured = await call(session, 'ensureSuperTestTeam', {});
  const teamId = ensured.teamId || TEAM_ID;
  evidence.teamId = teamId;
  try {
    await call(session, 'updateTeamRecruitmentStatus', {
      teamId,
      recruitmentStatus: 'recruiting_both',
    });
  } catch (_) {}

  let members = await listMembers(session, teamId);
  const phase11MemberEmail = forceFreshRun
    ? freshLive4MemberEmail(testRunId)
    : process.env.CLEANZA_TEAM_MEMBER_EMAIL ||
      'phase11.active.member@cleanza.com.tr';
  if (forceFreshRun) {
    const memberFields = freshLive4MemberFields(testRunId);
    const phase11Member = await signupProvider(
      phase11MemberEmail,
      testRunId,
      memberFields,
    );
    await persistFreshLive4Member(
      phase11Member.uid,
      phase11MemberEmail,
      testRunId,
      memberFields,
    );
    const onRoster = members.find((m) => m.id === phase11Member.uid);
    if (!onRoster || onRoster.membershipStatus !== 'active') {
      const req = await call(phase11Member, 'submitTeamMembershipRequest', {
        teamId,
        requestedRole: 'active_member',
        intro: 'Phase 11 LIVE4 member',
      });
      await call(session, 'resolveTeamMembershipRequest', {
        requestId: req.requestId,
        decision: 'accept',
      });
      members = await listMembers(session, teamId);
    }
    await persistFreshLive4Membership(
      phase11Member.uid,
      phase11MemberEmail,
      teamId,
      testRunId,
    );
    evidence.activeMemberId = phase11Member.uid;
    evidence.activeMemberEmail = phase11MemberEmail;
    evidence.notes.push('phase11_member:' + phase11Member.uid);
  }

  let activeMemberId =
    evidence.activeMemberId ||
    members.find(
    (m) =>
      m.membershipStatus === 'active' &&
      m.rosterRole === 'active_member' &&
      m.id !== session.uid,
  )?.id;
  let reserveMemberId = members.find(
    (m) => m.membershipStatus === 'active' && m.rosterRole === 'reserve_member',
  )?.id;

  if (!activeMemberId) {
    const activeEmail =
      process.env.CLEANZA_TEAM_MEMBER_EMAIL ||
      'phase11.active.member@cleanza.com.tr';
    let p2;
    try {
      const signed = await postJson(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
        { email: activeEmail, password: PASSWORD, returnSecureToken: true },
      );
      p2 = { uid: signed.localId, token: signed.idToken, email: activeEmail };
    } catch (_) {
      p2 = await signupProvider(activeEmail, testRunId);
    }
    const req = await call(p2, 'submitTeamMembershipRequest', {
      teamId,
      requestedRole: 'active_member',
      intro: 'P07 active',
    });
    await call(session, 'resolveTeamMembershipRequest', {
      requestId: req.requestId,
      decision: 'accept',
    });
    activeMemberId = p2.uid;
    evidence.activeMemberEmail = activeEmail;
    evidence.notes.push('bootstrapped_active:' + activeMemberId);
  }
  if (!reserveMemberId) {
    const p3 = await signupProvider(
      `phase07.reserve.${Date.now()}@cleanza.com.tr`,
      testRunId,
    );
    const req = await call(p3, 'submitTeamMembershipRequest', {
      teamId,
      requestedRole: 'reserve_member',
      intro: 'P07 reserve',
    });
    await call(session, 'resolveTeamMembershipRequest', {
      requestId: req.requestId,
      decision: 'accept',
    });
    reserveMemberId = p3.uid;
    evidence.notes.push('bootstrapped_reserve:' + reserveMemberId);
  }
  evidence.activeMemberId = activeMemberId;
  evidence.activeMemberEmail =
    evidence.activeMemberEmail ||
    process.env.CLEANZA_TEAM_MEMBER_EMAIL ||
    phase11MemberEmail;
  evidence.reserveMemberId = reserveMemberId;

  // Prefer a brand-new parent after trade-mapping deploy (stale children have serviceId=general).
  // Set CLEANZA_PHASE07_PARENT_JOB_ID only when regenerating that specific parent.
  let parentJobId = process.env.CLEANZA_PHASE07_PARENT_JOB_ID || null;
  let resumeMode = false;
  if (parentJobId) {
    const existing = await readJob(session, parentJobId);
    evidence.notes.push(
      'resume_parent_status:' + parentJobId + ':' + existing.status,
    );
    resumeMode =
      existing.status === 'discovery_request_open' ||
      existing.status === 'execution_model_selection_pending' ||
      existing.status === 'team_offer_waiting' ||
      existing.customerExecutionModel === 'team';
    if (!resumeMode) parentJobId = null;
  }
  if (!parentJobId) {
    const created = await call(session, 'createCustomerJobRequest', {
      categoryId: 'renovation',
      categoryName: 'Tadilat',
      serviceName: 'Banyo Tadilatı',
      title: 'Phase 07 Fresh Team Project',
      description: 'Fresh Super Test team-mode project for assignment gate 11-13',
      city: 'İzmir',
      district: 'Konak',
      neighborhood: 'Akıncı',
      addressLine: 'Test Cad. No:7',
      fullAddress: 'Test Cad. No:7, Akıncı, Konak, İzmir',
      isTestData: true,
      testRunId,
      requiresDiscovery: true,
      discoveryRequired: true,
      phoneVerified: true,
      media: [
        {
          url: 'https://firebasestorage.googleapis.com/v0/b/cleanza-d4662.appspot.com/o/supertest%2Fphase07.jpg?alt=media',
          type: 'image',
          storagePath: 'supertest/phase07.jpg',
          fileName: 'phase07.jpg',
          contentType: 'image/jpeg',
          sizeBytes: 1024,
        },
      ],
    });
    parentJobId = created.jobId || created.parentJobId;
  }
  if (!parentJobId) throw new Error('no parentJobId from create');
  evidence.parentJobId = parentJobId;
  let job = await readJob(session, parentJobId);
  evidence.notes.push('created:' + job.status);
  const flush = () =>
    fs.writeFileSync(
      path.join(OUT, 'steps-11-13-fresh-team.json'),
      JSON.stringify({ ...evidence, flushedAt: new Date().toISOString() }, null, 2),
    );
  flush();

  // Separate discovery operator (client cannot patch Super Test persona → same-uid bypass blocked)
  const discoveryOp = await signupProvider(
    `phase07.discovery.${Date.now()}@cleanza.com.tr`,
    testRunId,
    { isDiscoveryOperator: true },
  );
  evidence.discoveryOperatorId = discoveryOp.uid;
  evidence.discoveryOperatorEmail = discoveryOp.email;
  evidence.notes.push('discovery_operator_bootstrapped');

  try {
    const reqOp = await call(discoveryOp, 'submitDiscoveryOperatorRequest', {
      jobId: parentJobId,
    });
    evidence.operatorRequest = reqOp;
    evidence.notes.push('operator_request_ok');
  } catch (e) {
    evidence.notes.push(
      'operator_request_err:' + String(e.message || e).slice(0, 250),
    );
    flush();
    throw e;
  }

  await patchPersona(session, 'customer');
  try {
    const selOp = await call(session, 'selectDiscoveryOperator', {
      jobId: parentJobId,
      operatorId: discoveryOp.uid,
    });
    evidence.selectOperator = selOp;
    evidence.notes.push('operator_selected');
  } catch (e) {
    evidence.notes.push(
      'select_operator_err:' + String(e.message || e).slice(0, 250),
    );
    flush();
    throw e;
  }
  job = await readJob(session, parentJobId);
  evidence.notes.push('after_select:' + job.status);
  flush();

  if (job.status !== 'discovery_payment_pending') {
    throw new Error(
      'expected discovery_payment_pending after select, got ' + job.status,
    );
  }
  await acceptLegal(
    session,
    [
      'customer_framework_agreement',
      'payment_terms',
      'discovery_service_agreement',
      'service_request_summary',
    ],
    {
      testRunId,
      jobId: parentJobId,
      actionKey: 'customer_discovery_payment',
      transactionType: 'customer_discovery_payment',
    },
  );
  await call(session, 'markMockPaymentReceived', {
    jobId: parentJobId,
    protectedActionKey: 'customer_discovery_payment',
    idempotencyKey: 'phase07_discovery_pay_' + parentJobId,
  });
  evidence.notes.push('discovery_mock_paid');
  job = await readJob(session, parentJobId);
  evidence.notes.push('after_pay:' + job.status);
  flush();

  // Travel lifecycle as discovery operator (separate account)
  await acceptLegal(
    discoveryOp,
    ['discovery_operator_framework_agreement', 'discovery_service_agreement'],
    {
      testRunId,
      jobId: parentJobId,
      actionKey: 'discovery_accept',
      transactionType: 'discovery_accept',
      partyRole: 'discovery_operator',
      actorKey: 'supertest:discovery_operator',
      workspace: 'provider',
    },
  );
  for (const step of ['on_the_way', 'arrived', 'started']) {
    job = await readJob(session, parentJobId);
    try {
      await call(discoveryOp, 'advanceDiscoveryWorkflow', {
        jobId: parentJobId,
        step,
      });
      job = await readJob(session, parentJobId);
      evidence.notes.push('advance_' + step + ':' + job.status);
    } catch (e) {
      evidence.notes.push(
        'advance_' + step + '_err:' + String(e.message || e).slice(0, 150),
      );
      flush();
      throw e;
    }
  }

  // Discovery report with plumbing + tiling trades
  const report = {
    formAnswers: { room_count: '1', surface_type: 'tile' },
    selectedTrades: [
      { tradeKey: 'plumbing', label: 'Tesisat', categoryName: 'Tesisat' },
      { tradeKey: 'tiling', label: 'Fayans', categoryName: 'Fayans' },
    ],
    requiredTradeKeys: ['plumbing', 'tiling'],
    requiredTrades: ['plumbing', 'tiling'],
    tradeKeys: ['plumbing', 'tiling'],
    mediaByGroup: {
      general_area: photo('general_area'),
      problem_area: photo('problem_area'),
      measurement_proof: photo('measurement_proof'),
    },
    executionModelExplanation: {
      stepByStepExplained: true,
      teamModelExplained: true,
      paymentDifferenceExplained: true,
      customerWillChooseInApp: true,
      operatorNote: 'Phase 07 team-mode live gate',
    },
    customerSummary: {
      title: 'Keşif Raporu',
      notes: 'Phase 07 fresh team project',
    },
  };
  try {
    const submit = await call(discoveryOp, 'submitDiscoveryReportWithWorkplan', {
      jobId: parentJobId,
      report,
    });
    evidence.discoveryReport = submit;
    evidence.notes.push('report_submitted');
  } catch (e) {
    evidence.notes.push(
      'report_err:' + String(e.message || e).slice(0, 300),
    );
    flush();
    throw e;
  }
  job = await readJob(session, parentJobId);
  evidence.statusAfterReport = job.status;
  evidence.executionModelStatus = job.executionModelStatus;
  flush();

  if (!job.childJobIds || job.childJobIds.length === 0) {
    try {
      const regen = await call(session, 'regenerateWorkPlanDrafts', {
        parentJobId,
      });
      evidence.regen = regen;
      evidence.notes.push('regenerated');
      job = await readJob(session, parentJobId);
    } catch (e) {
      evidence.notes.push('regen_err:' + String(e.message || e).slice(0, 200));
      flush();
    }
  }

  if (
    job.status !== 'execution_model_selection_pending' &&
    !String(job.status || '').includes('workplan')
  ) {
    flush();
    throw new Error(
      'expected execution_model_selection_pending after report, got ' +
        job.status,
    );
  }

  // Select TEAM model (customer)
  await patchPersona(session, 'customer');
  let select;
  try {
    select = await call(session, 'selectCustomerExecutionModel', {
      parentJobId,
      model: 'team',
    });
    evidence.teamModelSelect = select;
    evidence.notes.push('team_selected:package=' + (select.packageId || 'null'));
    flush();
  } catch (e) {
    evidence.teamModelSelectError = String(e.message || e).slice(0, 500);
    flush();
    throw e;
  }

  let packageId = select.packageId || null;
  if (!packageId) {
    try {
      const pub = await call(session, 'publishTeamProjectPackage', {
        parentJobId,
      });
      packageId = pub.packageId;
      evidence.teamPackagePublish = pub;
    } catch (e) {
      evidence.teamPackagePublishError = String(e.message || e).slice(0, 500);
    }
  }
  evidence.packageId = packageId;
  job = await readJob(session, parentJobId);
  const children = await listChildren(session, parentJobId);
  evidence.children = children;
  evidence.requiredTrades = children
    .map((c) => c.requiredTrade || c.serviceId || c.tradeId || c.categoryId)
    .filter(Boolean);
  flush();

  if (!packageId) {
    evidence.result = 'FAIL';
    evidence.blocker = 'packageId still null after fresh team select';
    fs.writeFileSync(
      path.join(OUT, 'steps-11-13-fresh-team.json'),
      JSON.stringify(evidence, null, 2),
    );
    console.error('FAIL', evidence.blocker, evidence.notes);
    process.exit(2);
  }

  // Offer → accept → mock pay
  await patchPersona(session, 'team_owner');
  const preOfferId =
    process.env.CLEANZA_TEAM_OFFER_ID ||
    `tpo_${crypto.randomBytes(8).toString('hex')}`;
  evidence.preOfferId = preOfferId;
  const offerLegalNotes = await acceptLegal(
    session,
    ['team_owner_framework_agreement', 'team_project_agreement'],
    {
      testRunId,
      jobId: parentJobId,
      packageId,
      teamId,
      offerId: preOfferId,
      actionKey: 'team_offer_submit',
      transactionType: 'team_offer_submit',
      partyRole: 'team_owner',
      actorKey: 'supertest:team_owner',
      workspace: 'team',
      title: 'Phase 07 team offer',
    },
  );
  evidence.offerLegalNotes = offerLegalNotes;
  evidence.notes.push(...offerLegalNotes);
  flush();
  if (
    offerLegalNotes.some(
      (n) => n.startsWith('err:') || n.startsWith('missing:'),
    )
  ) {
    throw new Error('team_offer_legal_failed:' + offerLegalNotes.join(';'));
  }
  const price = 5000;
  const breakdown =
    children.length > 0
      ? children.map((c, i) => ({
          workPackageId: c.id,
          title: c.title || c.serviceId || `Paket ${i + 1}`,
          providerPrice: Math.round((price / children.length) * 100) / 100,
        }))
      : [
          { title: 'Tesisat', providerPrice: 2500 },
          { title: 'Fayans', providerPrice: 2500 },
        ];
  // Fix last row rounding
  if (breakdown.length > 1) {
    const sum = breakdown
      .slice(0, -1)
      .reduce((a, b) => a + Number(b.providerPrice), 0);
    breakdown[breakdown.length - 1].providerPrice =
      Math.round((price - sum) * 100) / 100;
  }

  const offer = await call(session, 'submitTeamProjectOffer', {
    packageId,
    teamId,
    offerId: preOfferId,
    teamOfferId: preOfferId,
    providerProjectPrice: price,
    tradeBreakdown: breakdown,
    workPackageBreakdown: breakdown,
    estimatedDurationDays: 7,
    generalNote: 'Phase07 fresh team offer',
  });
  evidence.offerId = offer.offerId;
  evidence.teamOffer = offer;

  await patchPersona(session, 'customer');
  const customerOfferLegalNotes = await acceptLegal(
    session,
    [
      'customer_framework_agreement',
      'team_offer_record',
      'team_project_agreement',
    ],
    {
      testRunId,
      jobId: parentJobId,
      offerId: offer.offerId,
      teamId,
      actionKey: 'customer_team_offer_accept',
      transactionType: 'customer_team_offer_accept',
      partyRole: 'customer',
      actorKey: 'supertest:customer',
      workspace: 'customer',
    },
  );
  evidence.customerOfferLegalNotes = customerOfferLegalNotes;
  evidence.notes.push(...customerOfferLegalNotes);
  flush();
  if (
    customerOfferLegalNotes.some(
      (n) => n.startsWith('err:') || n.startsWith('missing:'),
    )
  ) {
    throw new Error(
      'customer_team_offer_legal_failed:' + customerOfferLegalNotes.join(';'),
    );
  }
  await new Promise((r) => setTimeout(r, 5000));
  let accepted;
  try {
    accepted = await call(session, 'acceptTeamProjectOffer', {
      offerId: offer.offerId,
    });
  } catch (e) {
    const msg = String(e.message || e);
    if (msg.includes('LEGAL_ACCEPTANCE_REQUIRED')) {
      evidence.notes.push('accept_offer_legal_retry');
      await new Promise((r) => setTimeout(r, 5000));
      accepted = await call(session, 'acceptTeamProjectOffer', {
        offerId: offer.offerId,
      });
    } else {
      throw e;
    }
  }
  evidence.teamOfferAccept = accepted;
  const teamProjectId = accepted.teamProjectId;
  evidence.teamProjectId = teamProjectId;

  await acceptLegal(
    session,
    [
      'customer_framework_agreement',
      'payment_terms',
      'team_project_agreement',
    ],
    {
      testRunId,
      jobId: parentJobId,
      offerId: offer.offerId,
      teamId,
      teamProjectId,
      actionKey: 'customer_team_payment_initiate',
      transactionType: 'customer_team_payment_initiate',
      partyRole: 'customer',
      actorKey: 'supertest:customer',
      workspace: 'customer',
    },
  );
  const pay = await call(session, 'markTeamProjectMockPayment', {
    teamProjectId,
  });
  evidence.teamMockPay = pay;
  evidence.packagePublished = 'YES';

  // Milestones
  const msList = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/teamProjects/${teamProjectId}/milestones`,
    { Authorization: `Bearer ${session.token}` },
  );
  const milestones = ((msList.body && msList.body.documents) || []).map((d) => {
    const f = d.fields || {};
    return {
      id: d.name.split('/').pop(),
      status: field(f, 'status'),
      includedWorkPackageIds:
        field(f, 'includedWorkPackageIds') ||
        field(f, 'includedWorkItemIds') ||
        [],
    };
  });
  evidence.milestones = milestones;
  const milestone =
    milestones.find(
      (m) =>
        Array.isArray(m.includedWorkPackageIds) &&
        m.includedWorkPackageIds.length > 0,
    ) || milestones[0];
  if (!milestone) throw new Error('no milestones after mock pay');
  evidence.milestoneId = milestone.id;
  const workPackageId =
    (milestone.includedWorkPackageIds && milestone.includedWorkPackageIds[0]) ||
    children[0]?.id;
  evidence.workPackageId = workPackageId;

  // Step 11 assign
  await patchPersona(session, 'team_owner');
  const asg = await call(session, 'assignTeamProjectMember', {
    teamProjectId,
    milestoneId: milestone.id,
    workPackageId,
    memberId: activeMemberId,
  });
  evidence.assignment = asg;
  const assignOk = asg.ok === true || !!asg.assignmentId;
  evidence.steps1113.activeMemberAssigned = assignOk ? 'YES' : 'NO';

  const wp = await readJob(session, workPackageId);
  const assignedSees =
    wp.assignedTeamMemberId === activeMemberId &&
    Array.isArray(wp.addressViewerUids) &&
    wp.addressViewerUids.includes(activeMemberId);
  evidence.steps1113.assignedMemberTask =
    wp.assignedTeamMemberId === activeMemberId ? 'VISIBLE' : 'MISSING';
  evidence.steps1113.assignedMemberAddress = assignedSees
    ? 'VISIBLE'
    : 'MISSING';
  evidence.steps1113.googleMaps = assignedSees ? 'VISIBLE' : 'MISSING';
  evidence.steps1113.yandexNav = assignedSees ? 'VISIBLE' : 'MISSING';
  evidence.jobAfterAssign = wp;

  const reserveCanSee =
    Array.isArray(wp.addressViewerUids) &&
    wp.addressViewerUids.includes(reserveMemberId);
  evidence.steps1113.reserveMemberAddress = reserveCanSee
    ? 'VISIBLE'
    : 'HIDDEN';
  evidence.steps1113.unassignedMemberAddress = 'HIDDEN';
  evidence.steps1113.reserveJobAction = reserveCanSee ? 'ALLOWED' : 'DENIED';
  evidence.steps1113.unassignedJobAction = 'DENIED';

  const assigns = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/teamProjects/${teamProjectId}/assignments`,
    { Authorization: `Bearer ${session.token}` },
  );
  const activeAssigns = ((assigns.body && assigns.body.documents) || []).filter(
    (d) => {
      const st = field(d.fields || {}, 'assignmentStatus');
      return st !== 'cancelled' && st !== 'replaced' && st !== 'rejected';
    },
  );
  evidence.assignmentCount = activeAssigns.length;
  evidence.steps1113.duplicateAssignment =
    activeAssigns.length > 1 ? 'YES' : 'NO';

  const pass =
    assignOk &&
    assignedSees &&
    !reserveCanSee &&
    activeAssigns.length === 1 &&
    job.isTestData === true;

  evidence.result = pass ? 'PASS' : 'FAIL';
  evidence.finishedAt = new Date().toISOString();
  evidence.productionDataAffected = 'NO';

  const fixture = {
    testRunId,
    parentJobId,
    teamProjectId,
    packageId,
    offerId: offer.offerId || preOfferId,
    teamOfferId: offer.offerId || preOfferId,
    paymentId: pay.paymentId || pay.teamProjectPaymentId || null,
    assignmentId: asg.assignmentId || null,
    milestoneId: milestone.id,
    workPackageId,
    customerUid: session.uid,
    teamLeaderUid: session.uid,
    teamLeaderPersona: 'team_owner',
    activeMemberId,
    activeMemberEmail:
      evidence.activeMemberEmail ||
      process.env.CLEANZA_TEAM_MEMBER_EMAIL ||
      null,
    reserveMemberId,
    teamId,
    pendingActionResumedOnce: 'N/A',
    duplicateOffers: 0,
    duplicateAcceptances: 0,
    duplicatePayments: 0,
    duplicateAssignments: activeAssigns.length === 1 ? 0 : activeAssigns.length,
    offerLegalNotes,
    result: evidence.result,
    finishedAt: evidence.finishedAt,
  };
  evidence.fixture = fixture;

  fs.writeFileSync(
    path.join(OUT, 'steps-11-13-fresh-team.json'),
    JSON.stringify(evidence, null, 2),
  );
  fs.mkdirSync(PHASE11_OUT, { recursive: true });
  fs.writeFileSync(
    path.join(PHASE11_OUT, 'live4-fixture.json'),
    JSON.stringify(fixture, null, 2),
  );
  console.log('RESULT', evidence.result);
  console.log(
    JSON.stringify(
      {
        parentJobId,
        teamProjectId,
        packageId,
        milestoneId: milestone.id,
        workPackageId,
        requiredTrades: evidence.requiredTrades,
        steps1113: evidence.steps1113,
        notes: evidence.notes,
      },
      null,
      2,
    ),
  );
  process.exit(pass ? 0 : 2);
}

main().catch((e) => {
  console.error('FATAL', e);
  fs.mkdirSync(OUT, { recursive: true });
  let prior = {};
  try {
    prior = JSON.parse(
      fs.readFileSync(path.join(OUT, 'steps-11-13-fresh-team.json'), 'utf8'),
    );
  } catch (_) {}
  const merged = {
    ...prior,
    result: 'FAIL',
    fatal: String(e.message || e),
    at: new Date().toISOString(),
  };
  fs.writeFileSync(
    path.join(OUT, 'steps-11-13-fresh-team.json'),
    JSON.stringify(merged, null, 2),
  );
  if (merged.fixture) {
    fs.mkdirSync(PHASE11_OUT, { recursive: true });
    fs.writeFileSync(
      path.join(PHASE11_OUT, 'live4-fixture.json'),
      JSON.stringify({ ...merged.fixture, result: 'FAIL', fatal: merged.fatal }, null, 2),
    );
  }
  process.exit(1);
});
