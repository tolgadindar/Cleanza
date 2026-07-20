/**
 * Phase 10 S7 — Regulated integration live (pest or maintenance) through Phase 10 closure.
 * Prefer maintenance occurrence job from Phase 09 seed path.
 * Run: node tool/phase10_e2e/live_s7_regulated.js
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD =
  process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const OUT = path.resolve(__dirname, '../../.tool-results/phase10-live');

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

function soft(e) {
  return String(e.message || e).slice(0, 280);
}

async function auth() {
  const r = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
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

async function acceptLegal(session, documentType, jobId, testRunId, actionKey, offerId) {
  try {
    const gen = await call(session, 'generateLegalDocumentInstance', {
      documentType,
      isTestData: true,
      testRunId,
      transactionType: actionKey,
      protectedActionKey: actionKey,
      projectId: jobId,
      parentJobId: jobId,
      paymentId: jobId,
      offerId: offerId || null,
      scope: { jobId, projectId: jobId, parentJobId: jobId, offerId: offerId || null },
      requiredPartyUserIds: [session.uid],
      partyRoleByUserId: { [session.uid]: 'customer' },
      placeholderData: {
        'customer.fullName': 'Süper Test Müşteri',
        'provider.fullName': 'Süper Test Usta',
        'user.fullName': 'Süper Test',
        'project.projectId': jobId,
        'workPackage.title': 'Phase 10 S7',
        'offer.customerTotal': '1200',
        otpTransactionId: `otp_${jobId}`,
        contractDate: new Date().toISOString().slice(0, 10),
      },
      customerId: session.uid,
      providerId: session.uid,
    });
    if (gen.alreadyAccepted === true && gen.documentInstanceId && gen.documentHash) {
      try {
        await call(session, 'acceptLegalDocument', {
          documentInstanceId: gen.documentInstanceId,
          documentHash: gen.documentHash,
          action: 'accept',
        });
      } catch (_) {}
      return { ok: true, already: true };
    }
    if (!gen.documentInstanceId || !gen.documentHash) {
      return { ok: false, missing: true, gen };
    }
    await call(session, 'acceptLegalDocument', {
      documentInstanceId: gen.documentInstanceId,
      documentHash: gen.documentHash,
      action: 'accept',
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: soft(e) };
  }
}

async function ensureLegal(
  session,
  documentType,
  jobId,
  testRunId,
  actionKey,
  offerId,
) {
  let L = await acceptLegal(
    session,
    documentType,
    jobId,
    testRunId,
    actionKey,
    offerId,
  );
  if (!L.ok) {
    L = await acceptLegal(
      session,
      documentType,
      jobId,
      testRunId,
      actionKey,
      offerId,
    );
  }
  if (!L.ok) {
    throw new Error(
      'legal_fail_' + documentType + ':' + JSON.stringify(L).slice(0, 220),
    );
  }
  return L;
}

async function readJob(session, jobId) {
  const r = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = (r.body && r.body.fields) || {};
  return {
    status: field(f, 'status'),
    operationalAddressRevoked: field(f, 'operationalAddressRevoked'),
    addressLocked: field(f, 'addressLocked'),
    finalDeliveryId: field(f, 'finalDeliveryId'),
    qualityApproved: field(f, 'qualityApproved'),
    testRunId: field(f, 'testRunId'),
    isTestData: field(f, 'isTestData'),
    categoryId: field(f, 'categoryId') || field(f, 'serviceCategoryId'),
    regulatedDomain: field(f, 'regulatedDomain') || field(f, 'domain'),
  };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    scenario: 'S7_regulated',
    flowType: 'MAINTENANCE',
    notes: [],
    failures: [],
    pass: false,
    writtenAt: new Date().toISOString(),
  };

  const session = await auth();
  report.uid = session.uid;
  const user = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const testRunId =
    field((user.body && user.body.fields) || {}, 'activeSuperTestRunId') ||
    `phase10_s7_${Date.now()}`;
  report.testRunId = testRunId;

  try {
    await call(session, 'seedLegalTestTemplates', {});
    report.notes.push('legal_templates_seeded');
  } catch (e) {
    report.notes.push('legal_templates_soft:' + soft(e));
  }

  // Create pest-control job (regulated)
  const created = await call(session, 'createCustomerJobRequest', {
    categoryId: 'ilaclama',
    categoryName: 'İlaçlama',
    serviceName: 'Ev İlaçlama',
    serviceId: 'ilaclama',
    requestType: 'pest_control',
    fulfillmentModel: 'pest_control',
    title: 'Phase 10 S7 Regulated',
    description: 'Phase 10 regulated closure',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    addressLine: 'S7 Cad No:7',
    fullAddress: 'S7 Cad No:7 Alsancak Konak İzmir',
    requiresDiscovery: false,
    isTestData: true,
    testRunId,
    isEmergency: false,
    phoneVerified: true,
    media: [
      {
        url: 'https://firebasestorage.googleapis.com/v0/b/cleanza-d4662.appspot.com/o/supertest%2Fphase10.jpg?alt=media',
        type: 'image',
        storagePath: 'supertest/phase10.jpg',
        fileName: 'phase10.jpg',
        contentType: 'image/jpeg',
        sizeBytes: 1024,
      },
    ],
  });
  const jobId = created.jobId;
  report.jobId = jobId;
  report.flowType = 'PEST CONTROL';

  // Offer
  const offerCreated = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/offers`,
    {
      fields: {
        jobId: { stringValue: jobId },
        providerId: { stringValue: session.uid },
        price: { doubleValue: 1200 },
        status: { stringValue: 'pending' },
        createdAt: { timestampValue: new Date().toISOString() },
        isTestData: { booleanValue: true },
        testRunId: { stringValue: testRunId },
      },
    },
    { Authorization: `Bearer ${session.token}` },
  );
  const offerId = offerCreated.name.split('/').pop();
  report.offerId = offerId;

  for (const d of ['customer_framework_agreement', 'accepted_offer_record']) {
    await ensureLegal(session, d, jobId, testRunId, 'customer_offer_accept', offerId);
  }
  await call(session, 'acceptOfferForJob', {
    jobId,
    offerId,
    providerId: session.uid,
  });
  for (const d of [
    'customer_framework_agreement',
    'payment_terms',
    'direct_service_agreement',
  ]) {
    await ensureLegal(
      session,
      d,
      jobId,
      testRunId,
      'customer_payment_initiate',
      offerId,
    );
  }
  await call(session, 'markMockPaymentReceived', { jobId, offerId });
  report.notes.push('mock_paid');

  await call(session, 'advanceProviderWorkflow', {
    jobId,
    step: 'on_the_way',
    lat: 38.43,
    lng: 27.14,
  });
  await call(session, 'advanceProviderWorkflow', { jobId, step: 'arrived' });
  await call(session, 'advanceProviderWorkflow', { jobId, step: 'started' });

  // Missing report / evidence: Bitirdim and OTP denial
  try {
    await call(session, 'advanceProviderWorkflow', { jobId, step: 'completed' });
    report.failures.push('bitirdim_without_evidence');
  } catch (e) {
    report.notes.push('missing_evidence_denied:' + soft(e));
  }

  try {
    await call(session, 'confirmJobOtp', { jobId, otp: '123456' });
    report.failures.push('early_otp_allowed');
  } catch (e) {
    report.notes.push('early_otp_denied:' + soft(e));
  }

  // Evidence + Bitirdim before regulated pest report
  await call(session, 'recordJobEvidenceStage', {
    jobId,
    evidenceStage: 'before',
    mediaUrl: `supertest://s7/${jobId}/before`,
  });
  await call(session, 'recordJobEvidenceStage', {
    jobId,
    evidenceStage: 'after',
    mediaUrl: `supertest://s7/${jobId}/after`,
  });

  let bitirdim;
  try {
    bitirdim = await call(session, 'advanceProviderWorkflow', {
      jobId,
      step: 'completed',
    });
    report.afterBitirdim = bitirdim;
    report.notes.push('bitirdim:' + JSON.stringify(bitirdim).slice(0, 120));
  } catch (e) {
    report.failures.push('bitirdim_failed:' + soft(e));
  }

  // Credential eligibility after job exists
  try {
    const elig = await call(session, 'evaluateRegulatedProviderEligibility', {
      jobId,
      providerId: session.uid,
      isTestData: true,
      testRunId,
    });
    report.credentialGate = elig;
    report.notes.push('credential_eval:' + JSON.stringify(elig).slice(0, 160));
    if (elig.eligible === false) {
      report.failures.push('provider_ineligible');
    } else if (elig.domain !== 'pest_control') {
      report.failures.push('credential_domain_not_pest:' + elig.domain);
    }
  } catch (e) {
    report.notes.push('credential_eval_err:' + soft(e));
    report.failures.push('credential_eval_failed');
  }

  try {
    const bad = await call(session, 'evaluateRegulatedProviderEligibility', {
      jobId,
      providerId: session.uid,
      isTestData: true,
      testRunId: 'wrong_run_phase10',
      forceProductionTarget: true,
    });
    report.notes.push('wrong_run_eval:' + JSON.stringify(bad).slice(0, 120));
    if (bad.eligible === true && bad.domain === 'pest_control') {
      report.failures.push('wrong_run_still_eligible');
    }
  } catch (e) {
    report.notes.push('wrong_run_denied:' + soft(e));
  }

  let reportId = null;
  try {
    for (const d of ['pest_provider_agreement', 'pest_application_report']) {
      await ensureLegal(
        session,
        d,
        jobId,
        testRunId,
        'pest_application_report',
        offerId,
      );
    }
    const pest = await call(session, 'submitPestApplicationReport', {
      jobId,
      beforeEvidence: [`supertest://s7/${jobId}/before`],
      afterEvidence: [`supertest://s7/${jobId}/after`],
      targetPest: 'Hamamböceği',
      applicationArea: 'Mutfak ve banyo',
      productDetails: 'Test Pest Product / Test AI',
      applicationMethod: 'sprey',
      reentryInstructions: '2 saat sonra girilebilir',
      safetyPrecautions: 'Çocuk ve evcil hayvan uzak tutulsun',
      isTestData: true,
      testRunId,
    });
    reportId = pest.reportId;
    report.regulatedReport = pest;
    report.notes.push('pest_report:' + (pest.reportId || 'ok'));
  } catch (e) {
    report.failures.push('pest_report_failed:' + soft(e));
    report.notes.push('pest_report_err:' + soft(e));
    fs.writeFileSync(
      path.join(OUT, 'live-s7-regulated.json'),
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

  // OTP before review denial (after report, before approve)
  try {
    await call(session, 'confirmJobOtp', { jobId, otp: '123456' });
    report.failures.push('otp_before_review_allowed');
  } catch (e) {
    report.notes.push('otp_before_review_denied:' + soft(e));
    report.missingReportClosureDenial = /kanıt|rapor|onay|OTP|aşamada|henüz/i.test(
      soft(e),
    )
      ? 'PASS'
      : 'SOFT';
  }

  const jobPreReview = await readJob(session, jobId);
  if (
    ['work_completed', 'customer_review', 'otp_pending'].includes(
      String(jobPreReview.status ?? ''),
    )
  ) {
    try {
      const review = await call(session, 'approveJobQualityReview', { jobId });
      report.qualityReview = review;
    } catch (e) {
      report.failures.push('quality_review_failed:' + soft(e));
    }
  }

  for (const d of ['otp_acceptance_record', 'final_delivery_record']) {
    await ensureLegal(
      session,
      d,
      jobId,
      testRunId,
      'customer_final_delivery',
      offerId,
    );
  }

  let otp;
  try {
    otp = await call(session, 'confirmJobOtp', { jobId, otp: '123456' });
    report.otp = otp;
    try {
      await call(session, 'confirmJobOtp', { jobId, otp: '123456' });
      report.failures.push('duplicate_otp');
    } catch (e) {
      report.notes.push('duplicate_otp_denied:' + soft(e));
    }
  } catch (e) {
    report.failures.push('otp_failed:' + soft(e));
    fs.writeFileSync(
      path.join(OUT, 'live-s7-regulated.json'),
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

  const finalJob = await readJob(session, jobId);
  report.finalJob = finalJob;
  const fd = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/finalDeliveries/fd_${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  report.finalDelivery = { exists: fd.status === 200, id: `fd_${jobId}` };

  if (finalJob.status !== 'completed') report.failures.push('not_completed');
  if (!report.finalDelivery.exists) report.failures.push('no_final_delivery');
  if (
    finalJob.operationalAddressRevoked !== true &&
    finalJob.addressLocked !== true
  ) {
    report.failures.push('address_not_revoked');
  }

  report.providerEligibilityPass =
    report.credentialGate != null &&
    report.credentialGate.eligible === true &&
    report.credentialGate.domain === 'pest_control';
  report.phase09Regression = report.providerEligibilityPass !== true;
  report.postClosureProviderAddress =
    finalJob.operationalAddressRevoked === true || finalJob.addressLocked === true
      ? false
      : true;

  if (!report.regulatedReport || !report.regulatedReport.reportId) {
    report.failures.push('regulated_report_missing');
  }
  if (report.phase09Regression) {
    report.failures.push('phase09_regression');
  }

  report.pass = report.failures.length === 0;
  fs.writeFileSync(
    path.join(OUT, 'live-s7-regulated.json'),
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
        path.join(OUT, 'live-s7-regulated.json'),
        JSON.stringify(
          {
            scenario: 'S7_regulated',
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
