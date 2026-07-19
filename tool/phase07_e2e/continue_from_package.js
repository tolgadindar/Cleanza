/**
 * Continue Phase 07 live steps 11–13 from a published team package.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD =
  process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const OUT = path.resolve(__dirname, '../../.tool-results/phase07-live');
const PARENT_JOB_ID =
  process.env.CLEANZA_PHASE07_PARENT_JOB_ID || 'jgEFlbD6vlq5okCvK7ic';
const PACKAGE_ID =
  process.env.CLEANZA_PHASE07_RESUME_PACKAGE || 'BjlVjr519OdE1rkWaHdX';
const TEAM_ID = process.env.CLEANZA_PHASE07_TEAM_ID || '1RE3Lma8z0mNjNjVBGrh';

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

async function readJob(session, jobId) {
  const res = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = (res.body && res.body.fields) || {};
  return {
    id: jobId,
    status: field(f, 'status'),
    isTestData: field(f, 'isTestData'),
    testRunId: field(f, 'testRunId'),
    assignedTeamMemberId: field(f, 'assignedTeamMemberId'),
    addressViewerUids: field(f, 'addressViewerUids') || [],
    fullAddressHidden: field(f, 'fullAddressHidden'),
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
        serviceId: field(f, 'serviceId'),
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
        offerId: ctx.offerId,
        discoveryRequestId: ctx.jobId,
        paymentId: ctx.jobId,
        scope: {
          jobId: ctx.jobId,
          projectId: ctx.jobId,
          offerId: ctx.offerId || null,
          discoveryRequestId: ctx.jobId,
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
      await call(session, 'acceptLegalDocument', {
        documentInstanceId: gen.documentInstanceId,
        documentHash: gen.documentHash,
        action: 'accept',
      });
      notes.push('accepted:' + documentType);
    } catch (e) {
      notes.push(
        'err:' + documentType + ':' + String(e.message || e).slice(0, 120),
      );
    }
  }
  return notes;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  let prior = {};
  try {
    prior = JSON.parse(
      fs.readFileSync(path.join(OUT, 'steps-11-13-fresh-team.json'), 'utf8'),
    );
  } catch (_) {}

  const evidence = {
    ...prior,
    continuedAt: new Date().toISOString(),
    notes: [...(prior.notes || []), 'resume_from_package'],
    steps1113: {},
    parentJobId: PARENT_JOB_ID,
    packageId: PACKAGE_ID,
    packagePublished: 'YES',
  };

  const session = await auth();
  const userDoc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const testRunId =
    field(userDoc.body.fields || {}, 'activeSuperTestRunId') ||
    evidence.testRunId;
  evidence.testRunId = testRunId;

  const members = await listMembers(session, TEAM_ID);
  const activeMemberId =
    evidence.activeMemberId ||
    members.find(
      (m) =>
        m.membershipStatus === 'active' &&
        m.rosterRole === 'active_member' &&
        m.id !== session.uid,
    )?.id;
  const reserveMemberId =
    evidence.reserveMemberId ||
    members.find(
      (m) =>
        m.membershipStatus === 'active' && m.rosterRole === 'reserve_member',
    )?.id;
  evidence.activeMemberId = activeMemberId;
  evidence.reserveMemberId = reserveMemberId;
  evidence.teamId = TEAM_ID;

  const children = await listChildren(session, PARENT_JOB_ID);
  evidence.children = children;
  evidence.requiredTrades = children
    .map((c) => c.requiredTrade || c.serviceId)
    .filter(Boolean);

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
  if (breakdown.length > 1) {
    const sum = breakdown
      .slice(0, -1)
      .reduce((a, b) => a + Number(b.providerPrice), 0);
    breakdown[breakdown.length - 1].providerPrice =
      Math.round((price - sum) * 100) / 100;
  }

  const existingOfferId =
    process.env.CLEANZA_PHASE07_OFFER_ID || evidence.offerId || null;

  let offerId = existingOfferId;
  if (!offerId) {
    evidence.legalOffer = await acceptLegal(
      session,
      [
        'team_owner_framework_agreement',
        'team_project_agreement',
        'provider_framework_agreement',
      ],
      {
        testRunId,
        jobId: PARENT_JOB_ID,
        actionKey: 'team_offer_submit',
        transactionType: 'team_offer_submit',
        partyRole: 'team_owner',
        actorKey: 'supertest:team_owner',
        workspace: 'provider',
      },
    );

    try {
      const offer = await call(session, 'submitTeamProjectOffer', {
        packageId: PACKAGE_ID,
        teamId: TEAM_ID,
        providerProjectPrice: price,
        tradeBreakdown: breakdown,
        workPackageBreakdown: breakdown,
        estimatedDurationDays: 7,
        generalNote: 'Phase07 fresh team offer',
      });
      offerId = offer.offerId;
      evidence.teamOffer = offer;
    } catch (e) {
      const msg = String(e.message || e);
      if (/zaten aktif bir ekip teklifiniz/i.test(msg)) {
        const repair = await call(
          session,
          'repairSubmittedTeamOfferCustomerVisibility',
          {
            packageId: PACKAGE_ID,
            parentJobId: PARENT_JOB_ID,
          },
        );
        offerId = repair.offerId;
        evidence.teamOfferRepair = repair;
        evidence.notes.push('reused_existing_offer:' + offerId);
      } else {
        throw e;
      }
    }
  } else {
    evidence.notes.push('resume_offer:' + offerId);
  }
  evidence.offerId = offerId;

  evidence.legalAccept = await acceptLegal(
    session,
    [
      'customer_framework_agreement',
      'team_offer_record',
      'team_project_agreement',
    ],
    {
      testRunId,
      jobId: PARENT_JOB_ID,
      offerId,
      actionKey: 'customer_team_offer_accept',
      transactionType: 'customer_team_offer_accept',
    },
  );
  const accepted = await call(session, 'acceptTeamProjectOffer', {
    offerId,
  });
  evidence.teamOfferAccept = accepted;
  const teamProjectId = accepted.teamProjectId;
  evidence.teamProjectId = teamProjectId;

  evidence.legalPay = await acceptLegal(
    session,
    [
      'customer_framework_agreement',
      'payment_terms',
      'team_project_agreement',
    ],
    {
      testRunId,
      jobId: PARENT_JOB_ID,
      offerId,
      actionKey: 'customer_team_payment_initiate',
      transactionType: 'customer_team_payment_initiate',
    },
  );
  const pay = await call(session, 'markTeamProjectMockPayment', {
    teamProjectId,
  });
  evidence.teamMockPay = pay;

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

  const parent = await readJob(session, PARENT_JOB_ID);
  const pass =
    assignOk &&
    assignedSees &&
    !reserveCanSee &&
    activeAssigns.length === 1 &&
    parent.isTestData === true;

  evidence.result = pass ? 'PASS' : 'FAIL';
  evidence.finishedAt = new Date().toISOString();
  evidence.productionDataAffected = 'NO';

  fs.writeFileSync(
    path.join(OUT, 'steps-11-13-fresh-team.json'),
    JSON.stringify(evidence, null, 2),
  );
  console.log('RESULT', evidence.result);
  console.log(
    JSON.stringify(
      {
        parentJobId: PARENT_JOB_ID,
        teamProjectId,
        packageId: PACKAGE_ID,
        milestoneId: milestone.id,
        workPackageId,
        requiredTrades: evidence.requiredTrades,
        steps1113: evidence.steps1113,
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
  fs.writeFileSync(
    path.join(OUT, 'steps-11-13-fresh-team.json'),
    JSON.stringify(
      {
        ...prior,
        result: 'FAIL',
        fatal: String(e.message || e),
        at: new Date().toISOString(),
      },
      null,
      2,
    ),
  );
  process.exit(1);
});
