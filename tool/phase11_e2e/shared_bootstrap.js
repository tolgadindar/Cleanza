/**
 * Shared Super Test bootstrap helpers for Phase 11 live regression.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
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
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(raw.slice(0, 800)));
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
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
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

async function patchActiveCustomerJob(session, jobId) {
  const mask =
    'updateMask.fieldPaths=hasActiveCustomerFlow' +
    '&updateMask.fieldPaths=activeCustomerJobId' +
    '&updateMask.fieldPaths=activeCustomerProjectId' +
    '&updateMask.fieldPaths=activeCustomerFlowType' +
    '&updateMask.fieldPaths=updatedAt';
  try {
    await patchJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}?${mask}`,
      {
        fields: {
          hasActiveCustomerFlow: { booleanValue: true },
          activeCustomerJobId: { stringValue: jobId },
          activeCustomerProjectId: { stringValue: jobId },
          activeCustomerFlowType: { stringValue: 'discovery_request' },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      },
      { Authorization: `Bearer ${session.token}` },
    );
    return true;
  } catch (_) {
    // Live runners use CLEANZA_DISCOVERY_JOB_ID when client pointer patch is denied.
    return false;
  }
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
    childJobIds: field(f, 'childJobIds') || [],
    customerExecutionModel: field(f, 'customerExecutionModel'),
    assignedDiscoveryOperatorId: field(f, 'assignedDiscoveryOperatorId'),
  };
}

async function signupProvider(email, testRunId, extra = {}) {
  const signed = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${readApiKey()}`,
    { email, password: PASSWORD, returnSecureToken: true },
  );
  const session = { uid: signed.localId, token: signed.idToken, email };
  const fields = {
    uid: { stringValue: session.uid },
    email: { stringValue: email },
    isProvider: { booleanValue: true },
    providerStatus: { stringValue: 'approved' },
    status: { stringValue: 'approved' },
    providerApproved: { booleanValue: true },
    isApprovedProvider: { booleanValue: true },
    documentsApproved: { booleanValue: true },
    trainingCompleted: { booleanValue: true },
    city: { stringValue: 'İzmir' },
    serviceCity: { stringValue: 'İzmir' },
    isDiscoveryOperator: { booleanValue: extra.isDiscoveryOperator === true },
    isDiscoveryProvider: { booleanValue: extra.isDiscoveryOperator === true },
    canDoDiscovery: { booleanValue: extra.isDiscoveryOperator === true },
    canSubmitDiscoveryRequests: {
      booleanValue: extra.isDiscoveryOperator !== false,
    },
    isTestAccount: { booleanValue: true },
    isSuperTestAccount: { booleanValue: true },
    isTestData: { booleanValue: true },
    testRunId: { stringValue: testRunId },
    activeSuperTestRunId: { stringValue: testRunId },
    createdAt: { timestampValue: new Date().toISOString() },
    updatedAt: { timestampValue: new Date().toISOString() },
  };
  if (extra.isDiscoveryOperator) {
    fields.activeTestPersona = { stringValue: 'discovery_operator' };
  }
  try {
    await postJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users?documentId=${session.uid}`,
      { fields },
      { Authorization: `Bearer ${session.token}` },
    );
  } catch (_) {}
  return session;
}

async function acceptLegal(session, documentTypes, ctx) {
  for (const documentType of documentTypes) {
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
      discoveryRequestId: ctx.jobId,
      paymentId: ctx.jobId,
      scope: { jobId: ctx.jobId, projectId: ctx.jobId, discoveryRequestId: ctx.jobId },
      requiredPartyUserIds: [session.uid],
      partyRoleByUserId: { [session.uid]: ctx.partyRole || 'customer' },
      placeholderData: {
        'customer.fullName': 'Süper Test Müşteri',
        'provider.fullName': 'Süper Test Operatör',
        'user.fullName': 'Süper Test',
        'project.projectId': ctx.jobId,
        'workPackage.title': ctx.title || 'Phase 11 Keşif',
        'offer.customerTotal': '1500',
        contractDate: new Date().toISOString().slice(0, 10),
      },
    });
    if (gen.alreadyAccepted === true) continue;
    if (!gen.documentInstanceId || !gen.documentHash) continue;
    await call(session, 'acceptLegalDocument', {
      documentInstanceId: gen.documentInstanceId,
      documentHash: gen.documentHash,
      action: 'accept',
    });
  }
}

function photo(group) {
  return [
    {
      url: `https://firebasestorage.googleapis.com/v0/b/cleanza-d4662.appspot.com/o/supertest%2F${group}.jpg?alt=media`,
      storagePath: `supertest/${group}.jpg`,
      fileName: `${group}.jpg`,
      contentType: 'image/jpeg',
      sizeBytes: 1024,
      mediaType: 'photo',
      groupId: group,
    },
  ];
}

function discoveryReportPayload() {
  return {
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
      operatorNote: 'Phase 11 bootstrap',
    },
    customerSummary: { title: 'Keşif Raporu', notes: 'Phase 11 bootstrap' },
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
        sequenceIndex: field(f, 'sequenceIndex'),
        visibleToNormalProviders: field(f, 'visibleToNormalProviders'),
      };
    });
}

/**
 * Fresh discovery job through discovery_in_progress (travel-ready).
 */
async function bootstrapDiscoveryInProgress(options = {}) {
  const stopAt = options.stopAt || 'discovery_in_progress';
  let step = 'auth';
  try {
  const session = await auth();
  step = 'read_user';
  const userDoc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const userFields = (userDoc.body && userDoc.body.fields) || {};
  const testRunId =
    field(userFields, 'activeSuperTestRunId') ||
    field(userFields, 'activeTestRunId') ||
    `phase11_${Date.now()}`;
  if (!field(userFields, 'activeSuperTestRunId')) {
    throw new Error('activeSuperTestRunId missing on Super Test user');
  }

  step = 'create_job';
  const created = await call(session, 'createCustomerJobRequest', {
    categoryId: 'renovation',
    categoryName: 'Tadilat',
    serviceName: 'Banyo Tadilatı',
    title: 'Phase 11 Discovery Bootstrap',
    description: 'Phase 11 live discovery regression fixture',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Akıncı',
    addressLine: 'Test Cad. No:11',
    fullAddress: 'Test Cad. No:11, Akıncı, Konak, İzmir',
    isTestData: true,
    testRunId,
    requiresDiscovery: true,
    discoveryRequired: true,
    phoneVerified: true,
    media: photo('general_area'),
  });
  const jobId = created.jobId || created.parentJobId;
  if (!jobId) throw new Error('createCustomerJobRequest missing jobId');

  step = 'signup_operator';
  const discoveryOp = await signupProvider(
    `phase11.discovery.${Date.now()}@cleanza.com.tr`,
    testRunId,
    { isDiscoveryOperator: true },
  );
  step = 'operator_request';
  await call(discoveryOp, 'submitDiscoveryOperatorRequest', { jobId });
  step = 'select_operator';
  await patchPersona(session, 'customer');
  await call(session, 'selectDiscoveryOperator', {
    jobId,
    operatorId: discoveryOp.uid,
  });

  step = 'discovery_payment_legal';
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
      jobId,
      actionKey: 'customer_discovery_payment',
      transactionType: 'customer_discovery_payment',
    },
  );
  step = 'discovery_mock_pay';
  await call(session, 'markMockPaymentReceived', {
    jobId,
    protectedActionKey: 'customer_discovery_payment',
    idempotencyKey: `phase11_discovery_pay_${jobId}`,
  });

  if (stopAt === 'discovery_paid_assigned') {
    step = 'patch_pointer';
    const pointerPatched = await patchActiveCustomerJob(session, jobId);
    const job = await readJob(session, jobId);
    return {
      jobId,
      testRunId,
      status: job.status,
      discoveryOperatorId: discoveryOp.uid,
      discoveryOperatorEmail: discoveryOp.email,
      pointerPatched,
    };
  }

  step = 'operator_legal';
  await acceptLegal(
    discoveryOp,
    ['discovery_operator_framework_agreement', 'discovery_service_agreement'],
    {
      testRunId,
      jobId,
      actionKey: 'discovery_accept',
      transactionType: 'discovery_accept',
      partyRole: 'discovery_operator',
      actorKey: 'supertest:discovery_operator',
      workspace: 'provider',
    },
  );
  step = 'discovery_travel';
  for (const travelStep of ['on_the_way', 'arrived', 'started']) {
    await call(discoveryOp, 'advanceDiscoveryWorkflow', { jobId, step: travelStep });
  }

  step = 'patch_pointer';
  const pointerPatched = await patchActiveCustomerJob(session, jobId);
  const job = await readJob(session, jobId);
  return {
    jobId,
    testRunId,
    status: job.status,
    discoveryOperatorId: discoveryOp.uid,
    discoveryOperatorEmail: discoveryOp.email,
    pointerPatched,
  };
  } catch (e) {
    const msg = String(e.message || e);
    throw new Error(step + ':' + msg.slice(0, 500));
  }
}

/**
 * Fresh step-by-step two-package parent ready for Phase 06 offer/pay gate.
 */
async function bootstrapStepByStepReady() {
  const session = await auth();
  const base = await bootstrapDiscoveryInProgress({ stopAt: 'discovery_in_progress' });
  const jobId = base.jobId;
  const testRunId = base.testRunId;
  const opSignIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
    {
      email: base.discoveryOperatorEmail,
      password: PASSWORD,
      returnSecureToken: true,
    },
  );
  const opSession = {
    uid: opSignIn.localId,
    token: opSignIn.idToken,
    email: base.discoveryOperatorEmail,
  };
  let job = await readJob(session, jobId);
  await patchPersona(opSession, 'discovery_operator');

  await call(opSession, 'submitDiscoveryReportWithWorkplan', {
    jobId,
    report: discoveryReportPayload(),
  });
  job = await readJob(session, jobId);
  if (!job.childJobIds || job.childJobIds.length === 0) {
    await call(session, 'regenerateWorkPlanDrafts', { parentJobId: jobId });
    job = await readJob(session, jobId);
  }

  await patchPersona(session, 'customer');
  await call(session, 'selectCustomerExecutionModel', {
    parentJobId: jobId,
    model: 'step_by_step',
  });

  let children = await listChildren(session, jobId);
  const publishable = children.filter(
    (c) =>
      c.status === 'waiting_customer_publish_approval' ||
      c.status === 'draft_waiting_customer_approval',
  );
  if (publishable.length) {
    const first = publishable.sort(
      (a, b) => (a.sequenceIndex || 0) - (b.sequenceIndex || 0),
    )[0];
    await call(session, 'approveWorkPlanJobsForPublishing', {
      parentJobId: jobId,
      childJobIds: [first.id],
    });
  }

  children = await listChildren(session, jobId);
  const active = children.find(
    (c) =>
      c.status === 'ready_for_offers' ||
      c.visibleToNormalProviders === true ||
      c.status === 'open' ||
      c.status === 'waiting_offers',
  );
  await patchActiveCustomerJob(session, jobId);
  return {
    parentJobId: jobId,
    testRunId,
    activeChildId: active && active.id,
    children,
  };
}

module.exports = {
  PROJECT,
  EMAIL,
  PASSWORD,
  auth,
  call,
  readJob,
  patchActiveCustomerJob,
  bootstrapDiscoveryInProgress,
  bootstrapStepByStepReady,
  listChildren,
  readApiKey,
  postJson,
};
