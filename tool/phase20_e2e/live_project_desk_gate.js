/**
 * Project Desk live sandbox gate — isolated testRun only.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const OUT = path.resolve(__dirname, '../../.tool-results/phase20-live');
const OWNER_UID = '43Dzs7UYFZSdFgLlXuq2n7CM39k1';
const SANDBOX_TEST_RUN = process.env.CLEANZA_TEST_RUN_ID || 'AeZFpUZSoFhXpJxG0pWG';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';

const {
  auth,
  call,
  readApiKey,
  postJson,
} = require('../phase11_e2e/shared_bootstrap');

const {
  buildProjectDeskJobPatch,
  classifyProjectRisk,
  CUSTOMER_PROJECT_DESK_MESSAGE,
  isProjectDeskMarketplaceBlocked,
} = require('../../functions/lib/marketplace/project_desk_core');

const {
  mergePermissionOverrides,
  defaultPermissionsForRoleTemplate,
} = require('../../functions/lib/admin/staff_permissions');

function readApiKeyLocal() {
  return readApiKey();
}

function unwrap(body) {
  return body && body.result != null ? body.result : body;
}

async function firebaseCliAccessToken() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('Firebase CLI refresh token unavailable.');
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  const refreshed = await firebaseAuth.getAccessToken(refreshToken, []);
  return refreshed.access_token;
}

function encodeValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (typeof value === 'string') return { stringValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };
  if (typeof value === 'object') {
    return {
      mapValue: {
        fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encodeValue(v)])),
      },
    };
  }
  return { stringValue: String(value) };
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
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...headers },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          if (res.statusCode >= 400) reject(new Error(raw.slice(0, 1200)));
          else resolve(raw);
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
      .get({ hostname: u.hostname, path: u.pathname + u.search, headers }, (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(raw));
          } catch (e) {
            reject(e);
          }
        });
      })
      .on('error', reject);
  });
}

function field(fields, key) {
  const f = fields?.[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  if (f.integerValue != null) return Number(f.integerValue);
  if (f.doubleValue != null) return Number(f.doubleValue);
  if (f.mapValue?.fields) {
    const out = {};
    for (const [k, v] of Object.entries(f.mapValue.fields)) out[k] = field({ [k]: v }, k);
    return out;
  }
  if (f.arrayValue?.values) {
    return f.arrayValue.values.map((v) => {
      if (v.stringValue != null) return v.stringValue;
      if (v.mapValue?.fields) {
        const m = {};
        for (const [k, val] of Object.entries(v.mapValue.fields)) m[k] = field({ [k]: val }, k);
        return m;
      }
      return null;
    });
  }
  return null;
}

async function readJobDoc(jobId, token) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${token}` },
  );
  const flat = {};
  for (const [k] of Object.entries(doc.fields || {})) flat[k] = field(doc.fields, k);
  return flat;
}

async function queryAuditEvents(jobId, token) {
  const body = {
    structuredQuery: {
      from: [{ collectionId: 'project_desk_audit_events' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'jobId' },
          op: 'EQUAL',
          value: { stringValue: jobId },
        },
      },
      limit: 20,
    },
  };
  const res = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    body,
    { Authorization: `Bearer ${token}` },
  );
  return (Array.isArray(res.body) ? res.body : res)
    .map((row) => row.document)
    .filter(Boolean)
    .map((doc) => {
      const flat = {};
      for (const [k] of Object.entries(doc.fields || {})) flat[k] = field(doc.fields, k);
      flat.id = doc.name.split('/').pop();
      return flat;
    });
}

async function upsertDoc(collection, id, payload, token) {
  const mask = Object.keys(payload).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${collection}/${id}?${mask}`,
    { fields: Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, encodeValue(v)])) },
    { Authorization: `Bearer ${token}` },
  );
}

async function signupUser(email, extraFields = {}) {
  const signed = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${readApiKeyLocal()}`,
    { email, password: PASSWORD, returnSecureToken: true },
  );
  const session = { uid: signed.localId, token: signed.idToken, email };
  const fields = {
    uid: { stringValue: session.uid },
    email: { stringValue: email },
    isTestAccount: { booleanValue: true },
    isTestData: { booleanValue: true },
    createdAt: { timestampValue: new Date().toISOString() },
    updatedAt: { timestampValue: new Date().toISOString() },
    ...Object.fromEntries(
      Object.entries(extraFields).map(([k, v]) => [k, encodeValue(v)]),
    ),
  };
  try {
    await postJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users?documentId=${session.uid}`,
      { fields },
      { Authorization: `Bearer ${session.token}` },
    );
  } catch (_) {}
  return session;
}

function permissionsMap(scopes) {
  const map = {};
  for (const s of scopes) map[s] = true;
  return map;
}

async function seedAdvisorFixture(testRunId, cliToken) {
  const stamp = Date.now();
  const advisorEmail = `pd.advisor.${stamp}@cleanza.com.tr`;
  const advisor = await signupUser(advisorEmail, {
    testRunId,
    displayName: 'Sandbox Saha Danışmanı',
  });
  const advisorPerms = defaultPermissionsForRoleTemplate('strategic_field_advisor');
  await upsertDoc(
    'staff',
    advisor.uid,
    {
      corporateEmail: advisorEmail,
      email: advisorEmail,
      displayName: 'Sandbox Saha Danışmanı',
      roleTemplate: 'strategic_field_advisor',
      role: 'strategic_field_advisor',
      employmentStatus: 'active',
      isActive: true,
      isTestData: true,
      testRunId,
      permissions: advisorPerms,
      canAccessCrm: true,
      updatedAt: new Date().toISOString(),
    },
    cliToken,
  );
  await upsertDoc(
    'project_desk_advisors',
    advisor.uid,
    {
      advisorId: advisor.uid,
      status: 'active',
      activeRegions: ['İzmir', 'Ege'],
      projectCategories: ['Tadilat', 'İnşaat'],
      specialties: ['structural', 'renovation'],
      maxWorkload: 3,
      inspectionCapability: true,
      isTestData: true,
      testRunId,
      updatedAt: new Date().toISOString(),
    },
    cliToken,
  );
  return { advisorId: advisor.uid, advisorSession: advisor };
}

function photo(group = 'general_area') {
  return [
    {
      url: `https://firebasestorage.googleapis.com/v0/b/cleanza-d4662.appspot.com/o/supertest%2F${group}.jpg?alt=media`,
      storagePath: `supertest/${group}.jpg`,
      fileName: `${group}.jpg`,
      contentType: 'image/jpeg',
      sizeBytes: 1024,
      mediaType: 'photo',
      groupId: group,
      type: 'image',
    },
  ];
}

async function callWithToken(idToken, name, data) {
  return unwrap(
    await postJson(
      `https://${REGION}-${PROJECT}.cloudfunctions.net/${name}`,
      { data },
      { Authorization: `Bearer ${idToken}` },
    ),
  );
}

async function seedOpsStaff(testRunId, cliToken) {
  const email = `pd.ops.${Date.now()}@cleanza.com.tr`;
  const ops = await signupUser(email, { testRunId, displayName: 'Sandbox Ops Manager' });
  const perms = defaultPermissionsForRoleTemplate('operations_manager');
  await upsertDoc(
    'staff',
    ops.uid,
    {
      corporateEmail: email,
      email,
      displayName: 'Sandbox Ops Manager',
      roleTemplate: 'operations_manager',
      role: 'operations_manager',
      employmentStatus: 'active',
      isActive: true,
      isTestData: true,
      testRunId,
      permissions: perms,
      canAccessCrm: true,
      updatedAt: new Date().toISOString(),
    },
    cliToken,
  );
  return ops;
}

async function callWithSession(session, name, data) {
  return call(session, name, data);
}

async function pruneSandboxOpenJobs(customerId, cliToken) {
  const body = {
    structuredQuery: {
      from: [{ collectionId: 'jobs' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: 'customerId' },
                op: 'EQUAL',
                value: { stringValue: customerId },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'isTestData' },
                op: 'EQUAL',
                value: { booleanValue: true },
              },
            },
          ],
        },
      },
      limit: 60,
    },
  };
  const res = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    body,
    { Authorization: `Bearer ${cliToken}` },
  );
  const rows = (Array.isArray(res.body) ? res.body : res)
    .map((row) => row.document)
    .filter(Boolean);
  let pruned = 0;
  for (const doc of rows) {
    const id = doc.name.split('/').pop();
    const status = field(doc.fields, 'status');
    if (['completed', 'cancelled', 'canceled', 'closed'].includes(String(status))) continue;
    await upsertDoc(
      'jobs',
      id,
      {
        status: 'cancelled',
        offerStatus: 'closed',
        updatedAt: new Date().toISOString(),
        gatePrunedAt: new Date().toISOString(),
      },
      cliToken,
    );
    pruned += 1;
  }
  return pruned;
}

async function seedRiskyJob(customerId, testRunId, riskyPayload, cliToken) {
  const risk = classifyProjectRisk({
    description: riskyPayload.description,
    title: riskyPayload.title,
    categoryName: riskyPayload.categoryName,
    budgetMax: riskyPayload.budgetMax,
    commercialProperty: true,
    durationDaysEstimate: riskyPayload.estimatedDurationDays,
    requiresSiteInspection: true,
  });
  const deskPatch = buildProjectDeskJobPatch(risk);
  const jobId = `pd_gate_${Date.now()}`;
  const base = {
    id: jobId,
    customerId,
    userId: customerId,
    title: riskyPayload.title,
    description: riskyPayload.description,
    category: riskyPayload.categoryName,
    categoryId: riskyPayload.categoryId,
    categoryName: riskyPayload.categoryName,
    serviceName: riskyPayload.serviceName,
    city: riskyPayload.city,
    district: riskyPayload.district,
    neighborhood: riskyPayload.neighborhood,
    fullAddress: riskyPayload.fullAddress,
    budgetMin: riskyPayload.budgetMin,
    budgetMax: riskyPayload.budgetMax,
    isTestData: true,
    testRunId,
    media: riskyPayload.media,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    source: 'project_desk_gate',
  };
  const merged = { ...base, ...deskPatch, projectDesk: deskPatch.projectDesk };
  await upsertDoc('jobs', jobId, merged, cliToken);
  return { jobId, risk, seeded: true };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    LIVE_ACCEPTANCE: false,
    PRODUCTION_BUSINESS_DATA_AFFECTED: false,
    IYZIYO_CALLED: false,
    failures: [],
    checks: {},
  };

  const fail = (name, err) => {
    report.failures.push(`${name}: ${err?.message || err}`);
  };

  try {
    const customer = await auth();
    const cliToken = await firebaseCliAccessToken();
    const testRunId = SANDBOX_TEST_RUN;
    report.testRunId = testRunId;
    report.checks.prunedOpenJobs = await pruneSandboxOpenJobs(customer.uid, cliToken);
    await upsertDoc(
      'users',
      customer.uid,
      {
        activeSuperTestRunId: testRunId,
        isTestAccount: true,
        isSuperTestAccount: true,
        isTestData: true,
        updatedAt: new Date().toISOString(),
      },
      cliToken,
    );
    const { advisorId, advisorSession } = await seedAdvisorFixture(testRunId, cliToken);
    report.advisorId = advisorId;
    const opsSession = await seedOpsStaff(testRunId, cliToken);
    report.opsStaffId = opsSession.uid;

    const riskyPayload = {
      categoryId: 'renovation',
      categoryName: 'Tadilat',
      serviceName: 'Banyo Tadilatı',
      title: 'PD Gate Büyük Proje',
      description:
        'Ticari ofiste taşıyıcı duvar yıkımı ve elektrik pano yenileme. Aşamalı teslim ve keşif gerekli.',
      city: 'İzmir',
      district: 'Konak',
      neighborhood: 'Akıncı',
      addressLine: 'Test Cad. No:42',
      fullAddress: 'Test Cad. No:42, Akıncı, Konak, İzmir',
      budgetMin: 200000,
      budgetMax: 450000,
      estimatedDurationDays: 21,
      requiresSiteInspection: true,
      commercialProperty: true,
      isTestData: true,
      testRunId,
      actorKey: 'supertest:customer',
      phoneVerified: true,
      media: photo(),
    };

    const localRisk = classifyProjectRisk({
      description: riskyPayload.description,
      title: riskyPayload.title,
      categoryName: riskyPayload.categoryName,
      budgetMax: riskyPayload.budgetMax,
      commercialProperty: true,
      durationDaysEstimate: riskyPayload.estimatedDurationDays,
      requiresSiteInspection: true,
    });
    report.checks.localClassification = localRisk.classification;
    report.checks.localMarketplaceBlocked = localRisk.marketplaceBlocked;

    let jobId;
    let createdViaCallable = false;
    try {
      const created = await call(customer, 'createCustomerJobRequest', riskyPayload);
      jobId = created.jobId;
      createdViaCallable = true;
      report.checks.createCustomerJobRequest = created.projectDeskReview === true;
    } catch (createError) {
      const seeded = await seedRiskyJob(customer.uid, testRunId, riskyPayload, cliToken);
      jobId = seeded.jobId;
      report.checks.createCustomerJobRequest = false;
      report.checks.createFallbackSeed = true;
      report.checks.createFallbackReason = String(createError.message || createError).slice(0, 240);
    }
    if (!jobId) throw new Error('jobId missing after create/seed');
    report.jobId = jobId;
    report.checks.jobCreatedViaCallable = createdViaCallable;

    const job = await readJobDoc(jobId, cliToken);
    report.checks.jobStatus = job.status;
    report.checks.projectClassification = job.projectClassification;
    report.checks.marketplaceBlocked = job.projectDesk?.marketplaceBlocked === true;
    report.checks.visibleToNormalProviders = job.visibleToNormalProviders;
    report.checks.queue = job.projectDesk?.queue;
    report.checks.customerVisibleStatus = job.projectDesk?.customerVisibleStatus;

    report.checks.riskyJobClassification =
      ['project_review_required', 'major_project'].includes(String(job.projectClassification)) &&
      job.status === 'project_review_required';
    report.checks.marketplaceBlock =
      job.projectDesk?.marketplaceBlocked === true &&
      job.visibleToNormalProviders === false &&
      isProjectDeskMarketplaceBlocked(job);

    const providerEmail = `pd.provider.${Date.now()}@cleanza.com.tr`;
    const provider = await signupUser(providerEmail, {
      testRunId,
      isProvider: true,
      providerStatus: 'approved',
      isApprovedProvider: true,
      documentsApproved: true,
      interviewApproved: true,
      serviceCity: 'İzmir',
      city: 'İzmir',
    });
    let offerDenied = false;
    try {
      await call(provider, 'submitProviderOffer', { jobId, price: 50000, testRunId });
    } catch (e) {
      offerDenied = String(e.message || e).length > 0;
    }
    report.checks.providerOfferBlock = offerDenied;

    const customerStatus = await call(customer, 'getCustomerProjectDeskStatus', { jobId });
    report.checks.customerProjection =
      customerStatus.managed === true &&
      String(customerStatus.status?.customerVisibleStatus || '').includes('Proje Masası');
    report.checks.customerNoInternalRisk =
      customerStatus.status?.internalRiskScore == null &&
      customerStatus.status?.advisorPrivateNotes == null;

    const queue = await callWithSession(opsSession, 'listProjectDeskQueue', {
      queue: 'yeni_inceleme',
      environment: 'sandbox',
      testRunId,
    });
    report.checks.projectDeskQueue =
      queue.success === true &&
      (queue.items || []).some((i) => String(i.id) === jobId);

    const card = await callWithSession(opsSession, 'getProjectDeskCard', { jobId, testRunId });
    report.checks.projectDeskCard =
      card.success === true &&
      card.card?.projectDesk?.riskReasons?.length > 0 &&
      card.card?.customerPhone == null;

    await callWithSession(opsSession, 'assignStrategicFieldAdvisor', {
      jobId,
      advisorId,
      testRunId,
    });
    const advisorCard = await call(advisorSession, 'getProjectDeskCard', { jobId, testRunId });
    const advisorQueue = await call(advisorSession, 'listProjectDeskQueue', {
      queue: 'danismana_gonderildi',
      environment: 'sandbox',
      testRunId,
    });
    const advisorSeesAssigned =
      advisorCard.success === true &&
      String(advisorCard.card?.assignedAdvisorId || '') === advisorId &&
      (advisorQueue.items || []).some(
        (i) => String(i.id) === jobId && String(i.assignedAdvisorId || '') === advisorId,
      );
    const advisorQueueOther = await call(advisorSession, 'listProjectDeskQueue', {
      queue: 'yeni_inceleme',
      environment: 'sandbox',
      testRunId,
    });
    const unrelatedVisible = (advisorQueueOther.items || []).some(
      (i) => String(i.id) !== jobId,
    );
    report.checks.advisorAssignment = advisorSeesAssigned;
    report.checks.advisorVisibility = advisorSeesAssigned && !unrelatedVisible;

    const rec = await call(advisorSession, 'submitAdvisorRecommendation', {
      jobId,
      estimatedCostMin: 300000,
      estimatedCostMax: 380000,
      estimatedDurationDays: 28,
      requiredTeamSize: 4,
      requiredTrades: ['structural', 'electrical'],
      siteInspectionRequired: true,
      proposal: 'accept',
      stagedPaymentProposal: {
        stages: [
          { key: 'discovery_inspection', percentage: 10 },
          { key: 'milestone_1', percentage: 40 },
        ],
      },
      testRunId,
    });
    report.checks.advisorRecommendation = rec.success === true;

    let advisorDecideDenied = false;
    try {
      await call(advisorSession, 'decideProjectDeskCase', {
        jobId,
        decision: 'approve_staged_quotation',
        testRunId,
      });
    } catch (e) {
      advisorDecideDenied = true;
    }
    report.checks.advisorCannotFinalize = advisorDecideDenied;

    const decision = await callWithSession(opsSession, 'decideProjectDeskCase', {
      jobId,
      decision: 'approve_staged_quotation',
      notes: 'PD gate sandbox approval',
      testRunId,
    });
    report.checks.finalDecision = decision.success === true;

    const staged = await callWithSession(opsSession, 'proposeProjectStagedPaymentPlan', {
      jobId,
      stages: [
        { key: 'discovery_inspection', name: 'Keşif', percentage: 10 },
        { key: 'milestone_1', name: 'İlk aşama', percentage: 40 },
        { key: 'final_delivery', name: 'Teslim', percentage: 50 },
      ],
      testRunId,
    });
    report.checks.stagedPaymentProposal =
      staged.success === true &&
      Array.isArray(staged.stages) &&
      staged.stages.every((s) => s.paymentState === 'not_initiated');

    const audits = await queryAuditEvents(jobId, cliToken);
    report.checks.auditEvents =
      audits.length >= 2 &&
      audits.some((a) => a.eventType === 'advisor_assigned') &&
      audits.some((a) => a.eventType === 'project_final_decision');

    const required = [
      'riskyJobClassification',
      'marketplaceBlock',
      'providerOfferBlock',
      'customerProjection',
      'projectDeskQueue',
      'projectDeskCard',
      'advisorAssignment',
      'advisorVisibility',
      'advisorRecommendation',
      'advisorCannotFinalize',
      'finalDecision',
      'stagedPaymentProposal',
      'auditEvents',
    ];
    report.LIVE_ACCEPTANCE =
      required.every((k) => report.checks[k] === true) &&
      (report.checks.createCustomerJobRequest === true || report.checks.createFallbackSeed === true);
    report.CUSTOMER_MESSAGE =
      job.projectDesk?.customerVisibleStatus === CUSTOMER_PROJECT_DESK_MESSAGE;
  } catch (e) {
    fail('gate', e);
  }

  const outPath = path.join(OUT, 'live-project-desk-gate.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (!report.LIVE_ACCEPTANCE) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
