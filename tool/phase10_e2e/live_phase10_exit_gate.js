/**
 * Phase 10 EXIT GATE — evidence, quality, correction, CO, incident, OTP, closure.
 * Run: node tool/phase10_e2e/live_phase10_exit_gate.js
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
          resolve({ status: res.statusCode, body: parsed });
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
  if (f.doubleValue != null) return Number(f.doubleValue);
  if (f.mapValue) return f.mapValue;
  if (f.arrayValue) return f.arrayValue;
  return null;
}

async function auth() {
  const apiKey = readApiKey();
  const r = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  if (r.status >= 400) throw new Error('auth_failed:' + JSON.stringify(r.body).slice(0, 300));
  return { uid: r.body.localId, token: r.body.idToken };
}

async function callable(session, name, data) {
  const r = await postJson(
    `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
    { data },
    { Authorization: `Bearer ${session.token}` },
  );
  const err =
    r.body && (r.body.error || (r.status >= 400 ? r.body : null));
  if (err) {
    const e = new Error(
      typeof err === 'string'
        ? err
        : err.message || JSON.stringify(err).slice(0, 500),
    );
    e.code = err.status || err.code;
    e.raw = err;
    e.httpStatus = r.status;
    throw e;
  }
  return r.body.result || r.body;
}

async function readJob(session, jobId) {
  const r = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = (r.body && r.body.fields) || {};
  return {
    status: field(f, 'status'),
    paymentStatus: field(f, 'paymentStatus'),
    acceptedProviderId: field(f, 'acceptedProviderId'),
    operationalAddressRevoked: field(f, 'operationalAddressRevoked'),
    addressLocked: field(f, 'addressLocked'),
    finalDeliveryId: field(f, 'finalDeliveryId'),
    qualityApproved: field(f, 'qualityApproved'),
    hasOpenBlockingIncident: field(f, 'hasOpenBlockingIncident'),
    testRunId: field(f, 'testRunId'),
    isTestData: field(f, 'isTestData'),
  };
}

async function readFinalDelivery(session, jobId) {
  const r = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/finalDeliveries/fd_${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  return {
    exists: r.status === 200,
    id: field((r.body && r.body.fields) || {}, 'finalDeliveryId'),
  };
}

async function acceptLegal(session, documentType, jobId, testRunId, actionKey, offerId) {
  try {
    const gen = await callable(session, 'generateLegalDocumentInstance', {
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
        'user.fullName': 'Süper Test Müşteri',
        'project.projectId': jobId,
        'workPackage.title': 'Phase 10',
        'offer.customerTotal': '800',
        otpTransactionId: `otp_${jobId}`,
        contractDate: new Date().toISOString().slice(0, 10),
      },
      customerId: session.uid,
      providerId: session.uid,
    });
    if (gen.alreadyAccepted === true && gen.documentInstanceId && gen.documentHash) {
      // Re-accept scoped instance when generator returns prior acceptance.
      try {
        await callable(session, 'acceptLegalDocument', {
          documentInstanceId: gen.documentInstanceId,
          documentHash: gen.documentHash,
          action: 'accept',
        });
      } catch (_) {
        /* already accepted for this instance */
      }
      return { ok: true, already: true };
    }
    if (gen.alreadyAccepted === true && !gen.documentInstanceId) {
      return { ok: false, missing: true, gen, reason: 'already_without_instance' };
    }
    if (!gen.documentInstanceId || !gen.documentHash) {
      return { ok: false, missing: true, gen };
    }
    await callable(session, 'acceptLegalDocument', {
      documentInstanceId: gen.documentInstanceId,
      documentHash: gen.documentHash,
      action: 'accept',
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e.message || e).slice(0, 220) };
  }
}

function soft(err) {
  return String(err.message || err).slice(0, 280);
}

async function buildDirectJob(session, testRunId, report) {
  const created = await callable(session, 'createCustomerJobRequest', {
    categoryId: 'temizlik',
    categoryName: 'Temizlik',
    serviceName: 'Ev Temizliği',
    title: 'Phase 10 Direct Closure',
    description: 'Phase 10 evidence/OTP gate live',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    addressLine: 'Phase10 Test Cad. No:10',
    fullAddress: 'Phase10 Test Cad. No:10 Alsancak Konak İzmir',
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
  const jobId = created.jobId || created.id;
  if (!jobId) throw new Error('create job failed: ' + JSON.stringify(created).slice(0, 300));
  report.jobId = jobId;
  report.notes.push('created:' + jobId);

  // Offer via Firestore REST create (rules-validated)
  const offerBody = {
    fields: {
      jobId: { stringValue: jobId },
      providerId: { stringValue: session.uid },
      price: { doubleValue: 800 },
      status: { stringValue: 'pending' },
      createdAt: { timestampValue: new Date().toISOString() },
      isTestData: { booleanValue: true },
      testRunId: { stringValue: testRunId },
    },
  };
  const offerCreated = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/offers`,
    offerBody,
    { Authorization: `Bearer ${session.token}` },
  );
  if (offerCreated.status >= 400) {
    throw new Error('offer_create_failed:' + JSON.stringify(offerCreated.body).slice(0, 300));
  }
  const offerName = (offerCreated.body && offerCreated.body.name) || '';
  const offerId = offerName.split('/').pop();
  if (!offerId) throw new Error('offer id missing');
  report.offerId = offerId;

  for (const documentType of [
    'customer_framework_agreement',
    'accepted_offer_record',
  ]) {
    const L = await acceptLegal(
      session,
      documentType,
      jobId,
      testRunId,
      'customer_offer_accept',
      offerId,
    );
    if (!L.ok) throw new Error('legal_fail_' + documentType + ':' + JSON.stringify(L).slice(0, 160));
  }
  await callable(session, 'acceptOfferForJob', {
    jobId,
    offerId,
    providerId: session.uid,
  });
  for (const documentType of [
    'customer_framework_agreement',
    'payment_terms',
    'direct_service_agreement',
  ]) {
    const L = await acceptLegal(
      session,
      documentType,
      jobId,
      testRunId,
      'customer_payment_initiate',
      offerId,
    );
    if (!L.ok) {
      // Retry once for flaky template generation
      const L2 = await acceptLegal(
        session,
        documentType,
        jobId,
        testRunId,
        'customer_payment_initiate',
        offerId,
      );
      if (!L2.ok) {
        throw new Error(
          'legal_fail_' + documentType + ':' + JSON.stringify(L2).slice(0, 200),
        );
      }
    }
  }
  await callable(session, 'markMockPaymentReceived', { jobId, offerId });
  report.notes.push('mock_paid');
  return jobId;
}

async function buildDirectJobWithRetry(session, testRunId, report, attempts = 3) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      return await buildDirectJob(session, testRunId, report);
    } catch (e) {
      lastErr = e;
      report.notes.push('build_retry_' + i + ':' + soft(e));
    }
  }
  throw lastErr;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    phase: 10,
    notes: [],
    scenarios: {},
    pass: false,
    writtenAt: new Date().toISOString(),
  };
  const failures = [];

  const session = await auth();
  report.uid = session.uid;

  const userDoc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const uf = (userDoc.body && userDoc.body.fields) || {};
  const testRunId =
    field(uf, 'activeSuperTestRunId') ||
    field(uf, 'activeTestRunId') ||
    `phase10_${Date.now()}`;
  report.testRunId = testRunId;

  // --- SCENARIO 1: happy path ---
  const s1 = { name: 'direct_happy', notes: [] };
  try {
    const jobId = await buildDirectJobWithRetry(session, testRunId, s1);

    // Early OTP must fail
    try {
      await callable(session, 'confirmJobOtp', { jobId, otp: '123456' });
      failures.push('S1 early OTP unexpectedly succeeded');
      s1.notes.push('early_otp_UNEXPECTED_PASS');
    } catch (e) {
      s1.notes.push('early_otp_denied:' + soft(e));
    }

    // Evidence required before Bitirdim
    try {
      await callable(session, 'advanceProviderWorkflow', {
        jobId,
        step: 'on_the_way',
        lat: 38.43,
        lng: 27.14,
      });
      await callable(session, 'advanceProviderWorkflow', {
        jobId,
        step: 'arrived',
      });
      await callable(session, 'advanceProviderWorkflow', {
        jobId,
        step: 'started',
      });
      try {
        await callable(session, 'advanceProviderWorkflow', {
          jobId,
          step: 'completed',
        });
        failures.push('S1 Bitirdim without evidence unexpectedly succeeded');
        s1.notes.push('bitirdim_no_evidence_UNEXPECTED');
      } catch (e) {
        s1.notes.push('bitirdim_no_evidence_denied:' + soft(e));
      }

      await callable(session, 'recordJobEvidenceStage', {
        jobId,
        evidenceStage: 'before',
        mediaUrl: `supertest://evidence/${jobId}/before`,
      });
      await callable(session, 'recordJobEvidenceStage', {
        jobId,
        evidenceStage: 'after',
        mediaUrl: `supertest://evidence/${jobId}/after`,
      });
      // retry evidence idempotent
      const evRetry = await callable(session, 'recordJobEvidenceStage', {
        jobId,
        evidenceStage: 'before',
        mediaUrl: `supertest://evidence/${jobId}/before`,
      });
      s1.notes.push('evidence_retry_idempotent:' + !!evRetry.idempotent);

      const done = await callable(session, 'advanceProviderWorkflow', {
        jobId,
        step: 'completed',
      });
      s1.afterBitirdim = done.status;
      if (done.status !== 'work_completed') {
        failures.push('S1 Bitirdim expected work_completed got ' + done.status);
      }

      // OTP still denied before quality approve
      try {
        await callable(session, 'confirmJobOtp', { jobId, otp: '123456' });
        failures.push('S1 OTP before review unexpectedly succeeded');
      } catch (e) {
        s1.notes.push('otp_before_review_denied:' + soft(e));
      }

      const review = await callable(session, 'approveJobQualityReview', {
        jobId,
      });
      s1.afterReview = review.status;
      const reviewRetry = await callable(session, 'approveJobQualityReview', {
        jobId,
      });
      s1.notes.push('review_retry_idempotent:' + !!reviewRetry.idempotent);

      for (const documentType of [
        'otp_acceptance_record',
        'final_delivery_record',
      ]) {
        const otpTransactionId = `otp_${jobId}_${Date.now()}`;
        try {
          const gen = await callable(session, 'generateLegalDocumentInstance', {
            documentType,
            isTestData: true,
            testRunId,
            transactionType: 'customer_final_delivery',
            protectedActionKey: 'customer_final_delivery',
            workspace: 'customer',
            actorKey: 'supertest:customer',
            projectId: jobId,
            parentJobId: jobId,
            scope: {
              jobId,
              projectId: jobId,
              parentJobId: jobId,
            },
            requiredPartyUserIds: [session.uid],
            partyRoleByUserId: { [session.uid]: 'customer' },
            placeholderData: {
              'customer.fullName': 'Süper Test Müşteri',
              'provider.fullName': 'Süper Test Usta',
              'user.fullName': 'Süper Test Müşteri',
              'project.projectId': jobId,
              'workPackage.title': 'Phase 10 Doğrudan Hizmet',
              'offer.customerTotal': '800',
              otpTransactionId,
              contractDate: new Date().toISOString().slice(0, 10),
            },
            customerId: session.uid,
            providerId: session.uid,
          });
          if (gen.alreadyAccepted === true) {
            // Do not skip — prior acceptance may be for another job scope.
            s1.notes.push('otp_legal_already_reaccept:' + documentType);
          }
          if (!gen.documentInstanceId || !gen.documentHash) {
            if (gen.alreadyAccepted !== true) {
              throw new Error('otp_legal_gen_missing:' + documentType);
            }
          } else {
            await callable(session, 'acceptLegalDocument', {
              documentInstanceId: gen.documentInstanceId,
              documentHash: gen.documentHash,
              action: 'accept',
            });
            s1.notes.push('otp_legal_accepted:' + documentType);
          }
        } catch (e) {
          s1.notes.push('otp_legal_error_' + documentType + ':' + soft(e));
        }
      }

      const otp = await callable(session, 'confirmJobOtp', {
        jobId,
        otp: '123456',
      });
      s1.otp = otp;
      const job = await readJob(session, jobId);
      s1.finalJob = job;
      const fd = await readFinalDelivery(session, jobId);
      s1.finalDelivery = fd;

      if (job.status !== 'completed') failures.push('S1 job not completed');
      if (!fd.exists) failures.push('S1 final delivery missing');
      if (job.operationalAddressRevoked !== true && job.addressLocked !== true) {
        failures.push('S1 address not revoked');
      }

      // Duplicate OTP / final delivery
      try {
        await callable(session, 'confirmJobOtp', { jobId, otp: '123456' });
        failures.push('S1 duplicate OTP unexpectedly succeeded');
      } catch (e) {
        s1.notes.push('duplicate_otp_denied:' + soft(e));
      }
    } catch (e) {
      failures.push('S1 flow: ' + soft(e));
      s1.error = soft(e);
    }
  } catch (e) {
    failures.push('S1 setup: ' + soft(e));
    s1.error = soft(e);
  }
  report.scenarios.s1 = s1;

  // --- SCENARIO 2: correction path ---
  const s2 = { name: 'correction', notes: [] };
  try {
    const jobId = await buildDirectJobWithRetry(session, testRunId, s2);
    await callable(session, 'advanceProviderWorkflow', {
      jobId,
      step: 'on_the_way',
      lat: 38.43,
      lng: 27.14,
    });
    await callable(session, 'advanceProviderWorkflow', { jobId, step: 'arrived' });
    await callable(session, 'advanceProviderWorkflow', { jobId, step: 'started' });
    await callable(session, 'recordJobEvidenceStage', {
      jobId,
      evidenceStage: 'before',
      mediaUrl: `supertest://evidence/${jobId}/before`,
    });
    await callable(session, 'recordJobEvidenceStage', {
      jobId,
      evidenceStage: 'after',
      mediaUrl: `supertest://evidence/${jobId}/after`,
    });
    await callable(session, 'advanceProviderWorkflow', {
      jobId,
      step: 'completed',
    });
    const corr = await callable(session, 'requestJobCorrection', {
      jobId,
      reason: 'Eksik temizlik noktası',
      requiredItems: ['after_photo_kitchen'],
    });
    s2.correctionId = corr.correctionId;
    try {
      const corrDup = await callable(session, 'requestJobCorrection', {
        jobId,
        reason: 'retry',
        requiredItems: ['after_photo_kitchen'],
      });
      s2.notes.push('dup_correction_idempotent:' + !!corrDup.idempotent);
    } catch (e) {
      s2.notes.push('dup_correction_soft:' + soft(e));
    }

    await callable(session, 'submitJobCorrection', {
      jobId,
      correctionId: corr.correctionId,
      notes: 'Düzeltme tamam',
    });
    const subDup = await callable(session, 'submitJobCorrection', {
      jobId,
      correctionId: corr.correctionId,
    });
    s2.notes.push('dup_submit_idempotent:' + !!subDup.idempotent);

    const approved = await callable(session, 'approveJobQualityReview', {
      jobId,
    });
    s2.afterApprove = approved.status;
    if (approved.status !== 'otp_pending') {
      failures.push('S2 expected otp_pending after correction approve');
    }
    s2.afterSubmit = (await readJob(session, jobId)).status;
  } catch (e) {
    failures.push('S2: ' + soft(e));
    s2.error = soft(e);
  }
  report.scenarios.s2 = s2;

  // --- SCENARIO 4: Change Order ---
  const s4 = { name: 'change_order', notes: [] };
  try {
    const co = await callable(session, 'createContractChangeOrder', {
      isTestData: true,
      testRunId,
      jobId: s1.jobId || 'phase10_co_orphan',
      changeReason: 'Ek oda temizliği',
      oldScopeSnapshot: { rooms: 2 },
      newScopeSnapshot: { rooms: 3 },
      oldPriceSnapshot: { amount: 800 },
      newPriceSnapshot: { amount: 950 },
      requiredPartyUserIds: [session.uid],
    });
    s4.changeOrderId = co.changeOrderId;
    const accepted = await callable(session, 'acceptContractChangeOrder', {
      changeOrderId: co.changeOrderId,
    });
    s4.accept = accepted;
    const activated = await callable(
      session,
      'activateContractChangeOrderMockPayment',
      { changeOrderId: co.changeOrderId },
    );
    s4.activate = activated;
    const actDup = await callable(
      session,
      'activateContractChangeOrderMockPayment',
      { changeOrderId: co.changeOrderId },
    );
    s4.notes.push('activate_idempotent:' + !!actDup.idempotent);
    if (activated.status !== 'activated' && !actDup.idempotent) {
      failures.push('S4 change order not activated');
    }
    // Reject path on a second CO
    const co2 = await callable(session, 'createContractChangeOrder', {
      isTestData: true,
      testRunId,
      jobId: s1.jobId || 'phase10_co_orphan',
      changeReason: 'İptal edilecek',
      oldPriceSnapshot: { amount: 800 },
      newPriceSnapshot: { amount: 900 },
      requiredPartyUserIds: [session.uid],
    });
    const rejected = await callable(session, 'rejectContractChangeOrder', {
      changeOrderId: co2.changeOrderId,
    });
    s4.reject = rejected;
  } catch (e) {
    failures.push('S4: ' + soft(e));
    s4.error = soft(e);
  }
  report.scenarios.s4 = s4;

  // --- SCENARIO 5: blocking incident ---
  const s5 = { name: 'blocking_incident', notes: [] };
  try {
    const jobId = await buildDirectJobWithRetry(session, testRunId, s5);
    await callable(session, 'advanceProviderWorkflow', {
      jobId,
      step: 'on_the_way',
      lat: 38.43,
      lng: 27.14,
    });
    await callable(session, 'advanceProviderWorkflow', { jobId, step: 'arrived' });
    await callable(session, 'advanceProviderWorkflow', { jobId, step: 'started' });
    await callable(session, 'recordJobEvidenceStage', {
      jobId,
      evidenceStage: 'before',
      mediaUrl: `supertest://evidence/${jobId}/before`,
    });
    await callable(session, 'recordJobEvidenceStage', {
      jobId,
      evidenceStage: 'after',
      mediaUrl: `supertest://evidence/${jobId}/after`,
    });
    await callable(session, 'advanceProviderWorkflow', {
      jobId,
      step: 'completed',
    });
    await callable(session, 'approveJobQualityReview', { jobId });
    const inc = await callable(session, 'createJobIncident', {
      jobId,
      summary: 'Su kaçağı engelleyici olay',
      blocking: true,
      revokeAddress: true,
      idempotencyKey: `inc_${jobId}_1`,
    });
    s5.incidentId = inc.incidentId;
    const incDup = await callable(session, 'createJobIncident', {
      jobId,
      summary: 'retry',
      blocking: true,
      idempotencyKey: `inc_${jobId}_1`,
    });
    s5.notes.push('inc_idempotent:' + !!incDup.idempotent);

    try {
      await callable(session, 'confirmJobOtp', { jobId, otp: '123456' });
      failures.push('S5 OTP with blocking incident unexpectedly succeeded');
    } catch (e) {
      s5.notes.push('otp_blocked:' + soft(e));
    }

    await callable(session, 'resolveJobIncident', {
      incidentId: inc.incidentId,
      notes: 'Çözüldü',
    });
    s5.afterResolve = await readJob(session, jobId);
  } catch (e) {
    failures.push('S5: ' + soft(e));
    s5.error = soft(e);
  }
  report.scenarios.s5 = s5;

  // --- SCENARIO 6: OTP abuse (wrong code attempts) ---
  const s6 = { name: 'otp_abuse', notes: [] };
  try {
    const jobId = await buildDirectJobWithRetry(session, testRunId, s6);
    await callable(session, 'advanceProviderWorkflow', {
      jobId,
      step: 'on_the_way',
      lat: 38.43,
      lng: 27.14,
    });
    await callable(session, 'advanceProviderWorkflow', { jobId, step: 'arrived' });
    await callable(session, 'advanceProviderWorkflow', { jobId, step: 'started' });
    await callable(session, 'recordJobEvidenceStage', {
      jobId,
      evidenceStage: 'before',
      mediaUrl: `supertest://evidence/${jobId}/before`,
    });
    await callable(session, 'recordJobEvidenceStage', {
      jobId,
      evidenceStage: 'after',
      mediaUrl: `supertest://evidence/${jobId}/after`,
    });
    await callable(session, 'advanceProviderWorkflow', {
      jobId,
      step: 'completed',
    });
    await callable(session, 'approveJobQualityReview', { jobId });
    for (const documentType of [
      'otp_acceptance_record',
      'final_delivery_record',
    ]) {
      await acceptLegal(
        session,
        documentType,
        jobId,
        testRunId,
        'customer_final_delivery',
      );
    }
    let wrongDenied = 0;
    for (let i = 0; i < 3; i++) {
      try {
        await callable(session, 'confirmJobOtp', { jobId, otp: '000000' });
      } catch (e) {
        wrongDenied += 1;
        s6.notes.push('wrong_otp_' + i + ':' + soft(e));
      }
    }
    s6.wrongDenied = wrongDenied;
    if (wrongDenied < 3) failures.push('S6 wrong OTP not denied enough');
  } catch (e) {
    failures.push('S6: ' + soft(e));
    s6.error = soft(e);
  }
  report.scenarios.s6 = s6;

  report.failures = failures;
  report.pass = failures.length === 0;
  fs.writeFileSync(
    path.join(OUT, 'live-phase10-exit-gate.json'),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify({ pass: report.pass, failures }, null, 2));
  process.exit(report.pass ? 0 : 1);
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
