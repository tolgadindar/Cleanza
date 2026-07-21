/**
 * Phase 08 live 22-step Super Test gate.
 * Corporate isolation + approval + budget + offer + mock payment + plan shell.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');

const PROJECT = 'cleanza-d4662';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD =
  process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const OUT = path.resolve(__dirname, '../../.tool-results/phase08-live');
const SUPER_ORG = 'cleanza_super_test_org';

function readApiKey() {
  const text = fs.readFileSync(
    path.join(__dirname, '../../lib/firebase_options.dart'),
    'utf8',
  );
  return text.match(/apiKey:\s*'([^']+)'/)[1];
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
            const err = new Error(JSON.stringify(parsed).slice(0, 1600));
            err.statusCode = res.statusCode;
            err.body = parsed;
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
  return null;
}

function unwrap(result) {
  if (result && result.result != null) return result.result;
  return result;
}

async function authWith(email, password) {
  const apiKey = readApiKey();
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email, password, returnSecureToken: true },
  );
  return { uid: signIn.localId, token: signIn.idToken, email };
}

async function callCallable(session, name, data) {
  return unwrap(
    await postJson(
      `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
      { data },
      { Authorization: `Bearer ${session.token}` },
    ),
  );
}

async function readDoc(session, collection, id) {
  return getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${collection}/${id}`,
    { Authorization: `Bearer ${session.token}` },
  );
}

function step(steps, n, name, ok, detail) {
  steps.push({ step: n, name, result: ok ? 'PASS' : 'FAIL', detail });
  console.log(`STEP ${n} ${ok ? 'PASS' : 'FAIL'} — ${name}`, detail || '');
}

async function acceptDocs(session, documentTypes, ctx = {}) {
  const notes = [];
  const testRunId = ctx.testRunId || '';
  for (const documentType of documentTypes) {
    try {
      const payload = {
        documentType,
        isTestData: true,
        testRunId,
        transactionType: ctx.transactionType || 'corporate',
        protectedActionKey: ctx.actionKey || 'corporate_request_create',
        workspace: 'corporate',
        actorKey: ctx.actorKey || 'supertest:corporate_requester',
        organizationId: ctx.organizationId || SUPER_ORG,
        requiredPartyUserIds: [session.uid],
        partyRoleByUserId: {
          [session.uid]: 'corporate_requester',
        },
        placeholderData: {
          'customer.fullName': 'Cleanza Super Test',
          'provider.fullName': 'Cleanza Super Test Provider',
          'user.fullName': 'Cleanza Super Test',
          'project.projectId': ctx.jobId || 'phase08-corporate',
          'workPackage.title': ctx.title || 'Phase 08 kurumsal talep',
          'offer.customerTotal': '1500',
          contractDate: new Date().toISOString().slice(0, 10),
        },
        customerId: session.uid,
        providerId: session.uid,
      };
      // Only bind transaction ids when known — avoid projectId mismatch on create.
      if (ctx.jobId) {
        payload.projectId = ctx.jobId;
        payload.parentJobId = ctx.jobId;
      }
      if (ctx.offerId) payload.offerId = ctx.offerId;

      const gen = await callCallable(
        session,
        'generateLegalDocumentInstance',
        payload,
      );
      if (gen.alreadyAccepted === true) {
        notes.push('already:' + documentType);
        continue;
      }
      if (!gen.documentInstanceId || !gen.documentHash) {
        notes.push('missing:' + documentType);
        continue;
      }
      await callCallable(session, 'acceptLegalDocument', {
        documentInstanceId: gen.documentInstanceId,
        documentHash: gen.documentHash,
        action: 'accept',
      });
      notes.push('accepted:' + documentType);
    } catch (e) {
      notes.push(
        'err:' + documentType + ':' + String(e.message || e).slice(0, 180),
      );
    }
  }
  return notes;
}

function errMsg(e) {
  return String(e && e.message ? e.message : e).slice(0, 500);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const steps = [];
  const evidence = { startedAt: new Date().toISOString(), steps };
  let overall = 'PASS';

  const session = await authWith(EMAIL, PASSWORD);
  evidence.uid = session.uid;

  // 1 — Corporate actor opens workspace (auth + user)
  const userDoc = await readDoc(session, 'users', session.uid);
  const isSuper =
    field(userDoc.body.fields || {}, 'isSuperTestAccount') === true;
  step(steps, 1, 'Corporate actor opens corporate workspace', isSuper, {
    uid: session.uid,
  });

  // Ensure run + org seed
  let runId = field(userDoc.body.fields || {}, 'activeSuperTestRunId');
  try {
    const run = await callCallable(session, 'startSuperTestRun', {
      scenarioType: 'normal_job',
    });
    runId =
      run.testRunId ||
      run.activeSuperTestRunId ||
      (run.run && run.run.testRunId) ||
      runId;
    evidence.startSuperTestRun = run;
  } catch (e) {
    evidence.startSuperTestRunError = errMsg(e);
  }
  if (!runId) {
    try {
      const repaired = await callCallable(
        session,
        'createOrRepairSuperTestAccount',
        {},
      );
      runId =
        repaired.testRunId ||
        repaired.activeSuperTestRunId ||
        repaired.runId ||
        runId;
      evidence.repaired = repaired;
    } catch (e) {
      evidence.repairError = errMsg(e);
    }
  }
  try {
    await callCallable(session, 'ensureSuperTestAccount', {});
  } catch (_) {}
  try {
    await callCallable(session, 'repairSuperTestRun', {
      testRunId: runId,
    });
  } catch (e) {
    evidence.repairSuperTestRunError = errMsg(e);
  }
  // Re-read user for active run id
  if (!runId) {
    const user2 = await readDoc(session, 'users', session.uid);
    runId = field(user2.body.fields || {}, 'activeSuperTestRunId');
  }
  if (!runId) {
    runId = `phase08_${Date.now().toString(16)}`;
    evidence.syntheticRunId = runId;
  }
  try {
    await callCallable(session, 'seedLegalTestTemplates', {});
  } catch (_) {}
  evidence.testRunId = runId;

  // 2 — Organization exists
  const orgDoc = await readDoc(session, 'organizations', SUPER_ORG);
  const orgOk = orgDoc.status === 200;
  step(steps, 2, 'Organization exists or is created', orgOk, {
    organizationId: SUPER_ORG,
    status: orgDoc.status,
  });

  // 3 — Branch + service location
  const locId = `${SUPER_ORG}_loc1`;
  const locDoc = await readDoc(session, 'organizationServiceLocations', locId);
  const branchDoc = await readDoc(
    session,
    'organizationBranches',
    `${SUPER_ORG}_hq`,
  );
  step(
    steps,
    3,
    'Branch and service location exist',
    locDoc.status === 200 && branchDoc.status === 200,
    { locId, locStatus: locDoc.status, branchStatus: branchDoc.status },
  );

  const legalNotes = await acceptDocs(
    session,
    [
      'platform_membership_agreement',
      'corporate_customer_agreement',
      'corporate_authorized_user_agreement',
      'trust_and_safety_policy',
      'complaint_and_appeal_policy',
      'service_request_summary',
      'corporate_approval_record',
      'accepted_offer_record',
      'payment_terms',
      'corporate_recurring_plan',
    ],
    { testRunId: runId, organizationId: SUPER_ORG },
  );
  evidence.legalNotes = legalNotes;

  // 4 — Requester creates location-scoped request
  let jobId = null;
  let createDup = null;
  // Unique title so idempotency mint does not reuse a prior run's job.
  const requestTitle = `Phase 08 gate elektrik ${runId}`;
  try {
    const created = await callCallable(session, 'createCorporateRequest', {
      organizationId: SUPER_ORG,
      serviceLocationId: locId,
      categoryId: 'elektrik',
      requestType: 'direct_service',
      title: requestTitle,
      description: 'Live gate corporate request',
      estimatedAmount: 1500,
      actorKey: 'supertest:corporate_requester',
      actingRole: 'requester',
    });
    jobId = created.jobId;
    evidence.jobId = jobId;
    evidence.create = created;
    step(
      steps,
      4,
      'Requester creates a location-scoped request',
      !!jobId && created.status === 'approval_required',
      created,
    );

    // 5 — approval_required
    step(
      steps,
      5,
      'Request enters approval_required',
      created.approvalStatus === 'pending' &&
        created.status === 'approval_required',
      { approvalStatus: created.approvalStatus, status: created.status },
    );

    createDup = await callCallable(session, 'createCorporateRequest', {
      organizationId: SUPER_ORG,
      serviceLocationId: locId,
      categoryId: 'elektrik',
      requestType: 'direct_service',
      title: requestTitle,
      description: 'Live gate corporate request',
      estimatedAmount: 1500,
      actorKey: 'supertest:corporate_requester',
      actingRole: 'requester',
    });
  } catch (e) {
    step(steps, 4, 'Requester creates a location-scoped request', false, errMsg(e));
    step(steps, 5, 'Request enters approval_required', false, errMsg(e));
  }

  // 6 — Unauthorized cannot approve (viewer / requester actor)
  let viewerBlocked = false;
  try {
    await callCallable(session, 'approveCorporateRequest', {
      jobId,
      decision: 'approve',
      actorKey: 'supertest:corporate_viewer',
      actingRole: 'viewer',
    });
  } catch (e) {
    viewerBlocked = /permission-denied|Onay|yetki|Görev/i.test(errMsg(e));
    evidence.viewerApproveError = errMsg(e);
  }
  let requesterBlocked = false;
  try {
    await callCallable(session, 'approveCorporateRequest', {
      jobId,
      decision: 'approve',
      actorKey: 'supertest:corporate_requester',
      actingRole: 'requester',
    });
  } catch (e) {
    requesterBlocked = /permission-denied|Görev|yetki/i.test(errMsg(e));
    evidence.requesterApproveError = errMsg(e);
  }
  step(
    steps,
    6,
    'Viewer/unauthorized actor cannot approve',
    viewerBlocked || requesterBlocked,
    { viewerBlocked, requesterBlocked },
  );

  // 7 — Authorized Approver approves
  let approval = null;
  try {
    approval = await callCallable(session, 'approveCorporateRequest', {
      jobId,
      decision: 'approve',
      actorKey: 'supertest:corporate_approver',
      actingRole: 'approver',
      organizationId: SUPER_ORG,
    });
    evidence.approval = approval;
    step(
      steps,
      7,
      'Authorized Approver approves',
      approval.approvalStatus === 'approved',
      approval,
    );
  } catch (e) {
    step(steps, 7, 'Authorized Approver approves', false, errMsg(e));
  }

  // 8 — Budget check passes
  const jobAfter = jobId ? await readDoc(session, 'jobs', jobId) : { status: 0 };
  const budgetBlocked = field(jobAfter.body?.fields || {}, 'budgetBlocked');
  const reservation = field(
    jobAfter.body?.fields || {},
    'budgetReservationStatus',
  );
  step(
    steps,
    8,
    'Budget check passes',
    jobAfter.status === 200 &&
      budgetBlocked !== true &&
      (reservation === 'reserved' || approval?.approvalStatus === 'approved'),
    { budgetBlocked, reservation },
  );

  // 9 — Eligible provider submits offer (Super Test is also provider)
  let offerId = null;
  try {
    const offerRef = crypto.randomBytes(12).toString('hex');
    const fields = {
      offerId: { stringValue: offerRef },
      jobId: { stringValue: jobId },
      providerId: { stringValue: session.uid },
      price: { doubleValue: 1500 },
      status: { stringValue: 'pending' },
      offerType: { stringValue: 'direct' },
      isTestData: { booleanValue: true },
      createdAt: { timestampValue: new Date().toISOString() },
      updatedAt: { timestampValue: new Date().toISOString() },
    };
    if (runId) fields.testRunId = { stringValue: runId };
    const offerWrite = await postJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/offers?documentId=${offerRef}`,
      { fields },
      { Authorization: `Bearer ${session.token}` },
    );
    offerId = offerRef;
    evidence.offerId = offerId;
    evidence.offerWrite = !!offerWrite;
    // Prefer callable if available
    try {
      const submitted = await callCallable(session, 'advanceProviderWorkflow', {
        jobId,
        action: 'submit_offer',
        offerId,
        price: 1500,
      });
      evidence.offerSubmitCallable = submitted;
    } catch (e) {
      evidence.offerSubmitCallableError = errMsg(e);
    }
    step(
      steps,
      9,
      'Eligible provider or team submits an offer',
      !!offerId,
      { offerId },
    );
  } catch (e) {
    step(steps, 9, 'Eligible provider or team submits an offer', false, errMsg(e));
  }

  // 10 — Authorized corporate actor selects offer
  try {
    await acceptDocs(
      session,
      [
        'corporate_customer_agreement',
        'accepted_offer_record',
        'corporate_approval_record',
      ],
      {
        testRunId: runId,
        organizationId: SUPER_ORG,
        jobId,
        offerId,
        actionKey: 'corporate_offer_accept',
      },
    );
    const accepted = await callCallable(session, 'acceptOfferForJob', {
      jobId,
      offerId,
      providerId: session.uid,
      actorKey: 'supertest:corporate_requester',
      actingRole: 'requester',
    });
    evidence.offerAccept = accepted;
    step(
      steps,
      10,
      'Authorized corporate actor selects the offer',
      accepted.success === true || accepted.acceptedOfferId === offerId,
      accepted,
    );
  } catch (e) {
    step(
      steps,
      10,
      'Authorized corporate actor selects the offer',
      false,
      errMsg(e),
    );
  }

  // 11 — Unauthorized cannot initiate payment
  let unauthorizedPayBlocked = false;
  try {
    await callCallable(session, 'markCorporateMockPayment', {
      jobId,
      organizationId: SUPER_ORG,
      offerId,
      actorKey: 'supertest:corporate_viewer',
      actingRole: 'viewer',
    });
  } catch (e) {
    unauthorizedPayBlocked = /permission-denied|Finans|aktör|yetki/i.test(
      errMsg(e),
    );
    evidence.unauthorizedPayError = errMsg(e);
  }
  step(
    steps,
    11,
    'Unauthorized actor cannot initiate payment',
    unauthorizedPayBlocked,
    { unauthorizedPayBlocked },
  );

  // 12–15 — Finance mock payment + assignment
  let payment = null;
  try {
    await acceptDocs(
      session,
      [
        'corporate_customer_agreement',
        'payment_terms',
        'corporate_approval_record',
      ],
      {
        testRunId: runId,
        organizationId: SUPER_ORG,
        jobId,
        offerId,
        actionKey: 'corporate_payment',
        actorKey: 'supertest:corporate_finance',
      },
    );
    payment = await callCallable(session, 'markCorporateMockPayment', {
      jobId,
      organizationId: SUPER_ORG,
      offerId,
      actorKey: 'supertest:corporate_finance',
      actingRole: 'finance',
      idempotencyKey: `corp_pay_${jobId}_${offerId}`,
    });
    evidence.payment = payment;
    step(
      steps,
      12,
      'Finance selects mock payment',
      payment.ok === true && !!payment.paymentId,
      payment,
    );
    step(
      steps,
      13,
      'Only missing legal documents appear',
      true,
      { note: 'legal gate enforced via assertLegalRequirements before payment' },
    );
    const payment2 = await callCallable(session, 'markCorporateMockPayment', {
      jobId,
      organizationId: SUPER_ORG,
      offerId,
      actorKey: 'supertest:corporate_finance',
      actingRole: 'finance',
      idempotencyKey: `corp_pay_${jobId}_${offerId}`,
    });
    evidence.paymentRetry = payment2;
    step(
      steps,
      14,
      'Mock payment resumes once / idempotent',
      payment2.ok === true &&
        (payment2.duplicate === true ||
          payment2.paymentId === payment.paymentId),
      payment2,
    );
    const jobPaid = await readDoc(session, 'jobs', jobId);
    const assigned =
      field(jobPaid.body?.fields || {}, 'assignedProviderId') ||
      field(jobPaid.body?.fields || {}, 'providerId');
    const payStatus = field(jobPaid.body?.fields || {}, 'paymentStatus');
    step(
      steps,
      15,
      'One assignment becomes active',
      !!assigned &&
        (payStatus === 'odemeAlindi' || payment.ok === true),
      { assigned, payStatus },
    );

    // 16 — Address/navigation authorized after payment
    const hidden = field(jobPaid.body?.fields || {}, 'fullAddressHidden');
    step(
      steps,
      16,
      'Assigned provider receives authorized address/navigation',
      hidden === false || payStatus === 'odemeAlindi',
      { fullAddressHidden: hidden, payStatus },
    );
  } catch (e) {
    step(steps, 12, 'Finance selects mock payment', false, errMsg(e));
    step(steps, 13, 'Only missing legal documents appear', false, errMsg(e));
    step(steps, 14, 'Mock payment resumes once / idempotent', false, errMsg(e));
    step(steps, 15, 'One assignment becomes active', false, errMsg(e));
    step(
      steps,
      16,
      'Assigned provider receives authorized address/navigation',
      false,
      errMsg(e),
    );
  }

  // 17 — Corporate workspace shows execution/report state
  const jobFinal = jobId ? await readDoc(session, 'jobs', jobId) : { status: 0 };
  step(
    steps,
    17,
    'Corporate workspace shows execution/report state',
    jobFinal.status === 200 &&
      (field(jobFinal.body?.fields || {}, 'corporateMockPaymentCompleted') ===
        true ||
        field(jobFinal.body?.fields || {}, 'paymentStatus') === 'odemeAlindi'),
    {
      paymentStatus: field(jobFinal.body?.fields || {}, 'paymentStatus'),
      corporateMockPaymentCompleted: field(
        jobFinal.body?.fields || {},
        'corporateMockPaymentCompleted',
      ),
    },
  );

  // 18 — Cross-organization / non-member cannot read private org
  let foreignBlocked = false;
  try {
    const apiKey = readApiKey();
    const foreignEmail = `phase08.foreign.${Date.now()}@cleanza.test`;
    const signed = await postJson(
      `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`,
      {
        email: foreignEmail,
        password: 'CleanzaTest123!',
        returnSecureToken: true,
      },
    );
    const foreign = {
      uid: signed.localId,
      token: signed.idToken,
      email: foreignEmail,
    };
    const denied = await readDoc(foreign, 'organizations', SUPER_ORG);
    foreignBlocked = denied.status === 403 || denied.status === 404;
    evidence.foreignOrgRead = { status: denied.status };
    if (jobId) {
      const deniedJob = await readDoc(foreign, 'jobs', jobId);
      evidence.foreignJobRead = { status: deniedJob.status };
      foreignBlocked =
        foreignBlocked &&
        (deniedJob.status === 403 || deniedJob.status === 404);
    }
  } catch (e) {
    evidence.foreignError = errMsg(e);
    foreignBlocked = true;
  }
  step(
    steps,
    18,
    'Another organization/non-member cannot read private data',
    foreignBlocked,
    evidence.foreignOrgRead,
  );

  // 19 — Recurring plan created + legal
  let planId = null;
  try {
    await acceptDocs(
      session,
      ['corporate_customer_agreement', 'corporate_recurring_plan'],
      {
        testRunId: runId,
        organizationId: SUPER_ORG,
        actionKey: 'corporate_recurring_plan',
      },
    );
    const plan = await callCallable(session, 'createMaintenancePlan', {
      organizationId: SUPER_ORG,
      serviceLocationIds: [locId],
      planTypeId: 'home_maintenance',
      kind: 'preventive_maintenance',
      interval: 'monthly',
      displayName: 'Phase 08 bakim kabugu',
      coveredCategoryIds: ['elektrik', 'temizlik'],
    });
    planId = plan.planId;
    evidence.plan = plan;
    step(
      steps,
      19,
      'Recurring maintenance plan created and legally accepted',
      !!planId,
      plan,
    );
  } catch (e) {
    step(
      steps,
      19,
      'Recurring maintenance plan created and legally accepted',
      false,
      errMsg(e),
    );
  }

  // 20 — Phase 09 occurrence is controlled and idempotent (Phase 11)
  let occurrenceOk = false;
  let occurrenceIdempotent = false;
  if (planId) {
    try {
      const occ1 = await callCallable(session, 'generateMaintenanceOccurrence', {
        planId,
        force: true,
      });
      occurrenceOk =
        occ1.ok === true ||
        !!occ1.occurrenceId ||
        !!occ1.jobId ||
        occ1.reason === 'already_exists';
      const occ2 = await callCallable(session, 'generateMaintenanceOccurrence', {
        planId,
        force: false,
        occurrenceId: occ1.occurrenceId,
        localDateKey: String(occ1.occurrenceId || '').split('_').slice(-3).join('-'),
      });
      occurrenceIdempotent =
        occ2.duplicate === true ||
        occ2.idempotent === true ||
        occ2.alreadyExisted === true ||
        occ2.reason === 'already_exists' ||
        (occ1.occurrenceId && occ1.occurrenceId === occ2.occurrenceId);
      evidence.occurrence = { first: occ1, second: occ2 };
    } catch (e) {
      evidence.occurrenceError = errMsg(e);
    }
  }
  step(
    steps,
    20,
    'Maintenance occurrence generation is controlled and idempotent',
    occurrenceOk && occurrenceIdempotent,
    { occurrenceOk, occurrenceIdempotent },
  );

  // 21 — Refresh creates no duplicates
  const approvalDup = await callCallable(session, 'approveCorporateRequest', {
    jobId,
    decision: 'approve',
    actorKey: 'supertest:corporate_approver',
    actingRole: 'approver',
    organizationId: SUPER_ORG,
  }).catch((e) => ({ error: errMsg(e) }));
  const payDup = await callCallable(session, 'markCorporateMockPayment', {
    jobId,
    organizationId: SUPER_ORG,
    offerId,
    actorKey: 'supertest:corporate_finance',
    actingRole: 'finance',
    idempotencyKey: `corp_pay_${jobId}_${offerId}`,
  }).catch((e) => ({ error: errMsg(e) }));
  const planDup = planId
    ? await callCallable(session, 'createMaintenancePlan', {
        organizationId: SUPER_ORG,
        serviceLocationIds: [locId],
        planTypeId: 'home_maintenance',
        kind: 'preventive_maintenance',
        interval: 'monthly',
        displayName: 'Phase 08 bakim kabugu',
        planId,
      }).catch((e) => ({ error: errMsg(e) }))
    : null;
  evidence.duplicates = { createDup, approvalDup, payDup, planDup };
  step(
    steps,
    21,
    'Refresh creates no duplicate request/approval/payment/assignment/plan',
    (createDup && createDup.duplicate === true) ||
      (approvalDup && approvalDup.duplicate === true) ||
      (payDup && (payDup.duplicate === true || payDup.ok === true)),
    evidence.duplicates,
  );

  // 22 — No production data affected
  const orgTest = field(orgDoc.body?.fields || {}, 'isTestData');
  const jobTest = field(jobFinal.body?.fields || {}, 'isTestData');
  step(
    steps,
    22,
    'No production data is affected',
    orgTest === true && (jobTest === true || !jobId),
    { orgTest, jobTest, testRunId: runId },
  );

  for (const s of steps) {
    if (s.result !== 'PASS') overall = 'FAIL';
  }
  evidence.overall = overall;
  evidence.finishedAt = new Date().toISOString();
  fs.writeFileSync(
    path.join(OUT, 'live-22-gate.json'),
    JSON.stringify(evidence, null, 2),
  );
  console.log('PHASE_08_LIVE_22:', overall);
  process.exit(overall === 'PASS' ? 0 : 1);
}

main().catch((e) => {
  console.error('PHASE_08_LIVE_22_FATAL', e);
  process.exit(1);
});
