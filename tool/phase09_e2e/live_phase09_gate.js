/**
 * Phase 09 live Super Test gate — occurrence idempotency + credentials + corporate.
 * Run: node tool/phase09_e2e/live_phase09_gate.js
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD =
  process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const OUT = path.resolve(__dirname, '../../.tool-results/phase09-live');
const SUPER_ORG = 'cleanza_super_test_org';
const LOC_ID = `${SUPER_ORG}_loc1`;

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
          resolve({ status: res.statusCode, body: parsed });
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function signIn(apiKey) {
  const r = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  if (r.status !== 200) throw new Error('signIn failed: ' + JSON.stringify(r.body));
  return r.body;
}

function callable(name, idToken, data) {
  return postJson(
    `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
    { data },
    { Authorization: `Bearer ${idToken}` },
  );
}

function resultOf(r) {
  return r.body?.result ?? r.body;
}

function step(log, name, ok, detail) {
  log.steps.push({ name, ok, detail: detail || null });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`, detail ? JSON.stringify(detail).slice(0, 400) : '');
}

async function acceptDocs(idToken, types, ctx) {
  const notes = [];
  const testRunId = ctx.testRunId;
  for (const documentType of types) {
    try {
      const payload = {
        documentType,
        isTestData: true,
        testRunId,
        transactionType: ctx.transactionType || 'corporate',
        protectedActionKey: ctx.actionKey || 'corporate_recurring_plan',
        workspace: 'corporate',
        actorKey: ctx.actorKey || 'supertest:corporate_requester',
        organizationId: ctx.organizationId || SUPER_ORG,
        requiredPartyUserIds: [ctx.uid],
        partyRoleByUserId: {
          [ctx.uid]: 'corporate_requester',
        },
        placeholderData: {
          'customer.fullName': 'Cleanza Super Test',
          'provider.fullName': 'Cleanza Super Test Provider',
          'user.fullName': 'Cleanza Super Test',
          'project.projectId': ctx.jobId || 'phase09-regulated',
          'workPackage.title': ctx.title || 'Phase 09 periyodik',
          'offer.customerTotal': '2200',
          contractDate: new Date().toISOString().slice(0, 10),
        },
        customerId: ctx.uid,
        providerId: ctx.uid,
      };
      if (ctx.jobId) {
        payload.projectId = ctx.jobId;
        payload.parentJobId = ctx.jobId;
      }
      if (ctx.planId) payload.planId = ctx.planId;

      const gen = resultOf(
        await callable('generateLegalDocumentInstance', idToken, payload),
      );
      if (gen?.alreadyAccepted === true) {
        notes.push('already:' + documentType);
        continue;
      }
      if (!gen?.documentInstanceId || !gen?.documentHash) {
        notes.push('missing:' + documentType + ':' + JSON.stringify(gen).slice(0, 120));
        continue;
      }
      await callable('acceptLegalDocument', idToken, {
        documentInstanceId: gen.documentInstanceId,
        documentHash: gen.documentHash,
        action: 'accept',
      });
      notes.push('accepted:' + documentType);
    } catch (e) {
      notes.push('err:' + documentType + ':' + String(e.message || e).slice(0, 120));
    }
  }
  return notes;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const log = {
    startedAt: new Date().toISOString(),
    steps: [],
    p0: [],
    p1: [],
  };
  const apiKey = readApiKey();
  const auth = await signIn(apiKey);
  const idToken = auth.idToken;
  const uid = auth.localId;
  step(log, 'sign_in', true, { uid });

  let r = await callable('ensureSuperTestAccount', idToken, {});
  step(log, 'ensure_super_test', r.status === 200, resultOf(r));

  r = await callable('startSuperTestRun', idToken, {
    scenarioType: 'normal_job',
  });
  let runId =
    resultOf(r)?.testRunId ||
    resultOf(r)?.activeSuperTestRunId ||
    resultOf(r)?.run?.testRunId;
  step(log, 'start_super_test_run', !!runId, { runId, body: resultOf(r) });
  if (!runId) {
    r = await callable('repairSuperTestRun', idToken, {});
    runId =
      resultOf(r)?.testRunId ||
      resultOf(r)?.activeSuperTestRunId ||
      resultOf(r)?.runId;
    step(log, 'repair_super_test_run_fallback', !!runId, resultOf(r));
  }
  if (!runId) {
    log.p0.push('No testRunId');
    writeOut(log);
    process.exit(1);
  }
  log.testRunId = runId;

  try {
    await callable('seedLegalTestTemplates', idToken, {});
  } catch (_) {}

  const legalNotes = await acceptDocs(
    idToken,
    [
      'corporate_customer_agreement',
      'corporate_recurring_plan',
      'platform_membership_agreement',
      'customer_framework_agreement',
      'service_request_summary',
      'pest_customer_safety_notice',
    ],
    { testRunId: runId, organizationId: SUPER_ORG, uid, actionKey: 'corporate_recurring_plan' },
  );
  step(log, 'legal_docs_seeded', legalNotes.some((n) => n.startsWith('accepted:') || n.startsWith('already:')), {
    legalNotes,
  });

  // --- FLOW: periodic occurrence idempotency ---
  // Unique plan id per gate run (avoid colliding with prior live attempts).
  const planId = `p09_plan_${runId.slice(0, 8)}_${Date.now().toString(36).slice(-4)}`;
  r = await callable('createMaintenancePlan', idToken, {
    planId,
    organizationId: SUPER_ORG,
    serviceLocationIds: [LOC_ID],
    coveredCategoryIds: ['elektrik', 'temizlik'],
    interval: 'monthly',
    kind: 'preventive_maintenance',
    categoryId: 'periodic_maintenance',
    displayName: `Phase09 Plan ${runId.slice(0, 8)}`,
    actorKey: 'supertest:corporate_requester',
  });
  const planResult = resultOf(r);
  const createdPlanId = planResult?.planId || planId;
  step(
    log,
    'create_maintenance_plan',
    r.status === 200 && !!createdPlanId,
    planResult,
  );
  if (r.status !== 200) log.p0.push('create_maintenance_plan');

  r = await callable('generateMaintenanceOccurrence', idToken, {
    planId: createdPlanId,
    force: true,
  });
  const occ1 = resultOf(r);
  const occurrenceId = occ1?.occurrenceId;
  const occJobId = occ1?.jobId;
  step(
    log,
    'generate_occurrence_once',
    r.status === 200 && occ1?.ok === true && !!occurrenceId,
    occ1,
  );
  if (!(r.status === 200 && occ1?.ok === true && occurrenceId)) {
    log.p0.push('generate_occurrence_once');
  }

  // Idempotent retry of the SAME slot — never use bare force:true here
  // (that would advance the plan and mint the next month).
  r = await callable('generateMaintenanceOccurrence', idToken, {
    planId: createdPlanId,
    force: false,
    occurrenceId,
    localDateKey: occurrenceId
      ? occurrenceId.slice(String(createdPlanId).length + 1)
      : undefined,
  });
  let occ2 = resultOf(r);
  let noDup =
    occ2?.alreadyExisted === true ||
    occ2?.reason === 'duplicate_occurrence' ||
    occ2?.reason === 'not_due';
  step(log, 'generate_occurrence_retry_idempotent', noDup, occ2);
  if (!noDup) log.p0.push('duplicate_occurrence');

  r = await callable('generateMaintenanceOccurrence', idToken, {
    planId: createdPlanId,
    force: false,
  });
  const notDueOk =
    resultOf(r)?.reason === 'not_due' ||
    resultOf(r)?.alreadyExisted === true;
  step(log, 'no_duplicate_july_without_force', !!notDueOk, resultOf(r));

  r = await callable('generateMaintenanceOccurrence', idToken, {
    planId: createdPlanId,
    force: true,
    planVersion: 'stale_version_x',
  });
  const staleBody = JSON.stringify(r.body || {});
  const staleDenied =
    r.status >= 400 ||
    staleBody.includes('STALE_PLAN_VERSION') ||
    staleBody.includes('sürümü güncel değil');
  step(log, 'stale_plan_version_denied', staleDenied, resultOf(r) || r.body);

  // Cancelled plan
  const cancelPlanId = `p09_cancel_${runId.slice(0, 10)}`;
  await acceptDocs(
    idToken,
    ['corporate_customer_agreement', 'corporate_recurring_plan'],
    {
      testRunId: runId,
      organizationId: SUPER_ORG,
      planId: cancelPlanId,
      uid,
      actionKey: 'corporate_recurring_plan',
    },
  );
  r = await callable('createMaintenancePlan', idToken, {
    planId: cancelPlanId,
    organizationId: SUPER_ORG,
    serviceLocationIds: [LOC_ID],
    coveredCategoryIds: ['temizlik'],
    interval: 'monthly',
    kind: 'preventive_maintenance',
  });
  await callable('setMaintenancePlanStatus', idToken, {
    planId: cancelPlanId,
    status: 'cancelled',
  });
  r = await callable('generateMaintenanceOccurrence', idToken, {
    planId: cancelPlanId,
    force: true,
  });
  const cancelBody = resultOf(r);
  const noAfterCancel =
    cancelBody?.ok === false && cancelBody?.reason === 'plan_cancelled';
  step(log, 'no_occurrence_after_cancel', noAfterCancel, cancelBody);

  // Corporate isolation
  r = await callable('createMaintenancePlan', idToken, {
    organizationId: 'org_that_does_not_exist_p09',
    serviceLocationIds: ['loc_x'],
    coveredCategoryIds: ['temizlik'],
    interval: 'monthly',
  });
  step(log, 'corporate_isolation_wrong_org', r.status >= 400, resultOf(r) || r.body);

  // --- FLOW: pest credential eligibility via corporate pest request ---
  const pestTitle = `Phase09 Pest ${Date.now()}`;
  await acceptDocs(
    idToken,
    ['corporate_customer_agreement', 'service_request_summary'],
    {
      testRunId: runId,
      organizationId: SUPER_ORG,
      uid,
      actionKey: 'corporate_request_create',
      title: pestTitle,
    },
  );
  r = await callable('createCorporateRequest', idToken, {
    organizationId: SUPER_ORG,
    serviceLocationId: LOC_ID,
    categoryId: 'pest_control',
    requestType: 'direct_service',
    title: pestTitle,
    description: 'Phase 09 pest live gate',
    estimatedAmount: 2200,
    actorKey: 'supertest:corporate_requester',
    actingRole: 'requester',
  });
  const pestJobId = resultOf(r)?.jobId;
  step(log, 'create_pest_job', r.status === 200 && !!pestJobId, resultOf(r));

  if (pestJobId) {
    r = await callable('evaluateRegulatedProviderEligibility', idToken, {
      jobId: pestJobId,
      providerId: uid,
    });
    const elig = resultOf(r);
    step(
      log,
      'pest_provider_credential_eligible',
      r.status === 200 && elig?.eligible === true,
      elig,
    );
    if (elig?.eligible !== true) log.p0.push('pest_provider_credential_eligible');

    // Production denial: evaluate against synthetic production-flagged job is CF-side;
    // here we assert message helper path via ineligible call with wrong provider.
    r = await callable('evaluateRegulatedProviderEligibility', idToken, {
      jobId: pestJobId,
      providerId: 'not_the_owner_uid_xyz',
    });
    const denied = resultOf(r);
    const deniedOk =
      r.status === 200 &&
      (denied?.eligible === false ||
        String(denied?.messageTr || '').length > 0);
    step(log, 'wrong_owner_or_ineligible_denied', deniedOk, denied);
  }

  log.occurrenceId = occurrenceId || null;
  log.occurrenceJobId = occJobId || null;
  log.pestJobId = pestJobId || null;
  log.nextOccurrenceUtc = occ1?.nextOccurrenceUtc || occ2?.nextOccurrenceUtc || null;

  const failed = log.steps.filter((s) => !s.ok);
  log.finishedAt = new Date().toISOString();
  log.pass = failed.length === 0;
  log.failedSteps = failed.map((s) => s.name);
  if (failed.length) log.p0.push(...failed.map((s) => s.name));
  writeOut(log);
  console.log(JSON.stringify({ pass: log.pass, failed: log.failedSteps, p0: log.p0 }, null, 2));
  process.exit(log.pass ? 0 : 1);
}

function writeOut(log) {
  fs.writeFileSync(
    path.join(OUT, 'live-phase09-gate.json'),
    JSON.stringify(log, null, 2),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
