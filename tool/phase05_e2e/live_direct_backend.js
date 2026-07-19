/**
 * Phase 05 live: direct-service happy path (non-discovery).
 * request → offer → accept → mock pay → Yola → Ulaştım → Başladım → Bitirdim → OTP
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || '';
const OUT = path.resolve(__dirname, '../../.tool-results/phase05-live');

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
              resolve(JSON.parse(raw));
            } catch (e) {
              resolve(raw);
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

async function auth() {
  const apiKey = readApiKey();
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  return { uid: signIn.localId, token: signIn.idToken };
}

async function callCallable(session, name, data) {
  return postJson(
    `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
    { data },
    { Authorization: `Bearer ${session.token}` },
  );
}

async function patchPersona(session, persona) {
  const mask =
    'updateMask.fieldPaths=activeTestPersona&updateMask.fieldPaths=updatedAt';
  try {
    return await patchJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}?${mask}`,
      {
        fields: {
          activeTestPersona: { stringValue: persona },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      },
      { Authorization: `Bearer ${session.token}` },
    );
  } catch (e) {
    // Non-fatal for live gate if persona field is locked.
    console.warn('patchPersona_failed', persona, String(e.message || e).slice(0, 200));
    return null;
  }
}

async function readJob(session, jobId) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = doc.fields || {};
  return {
    status: field(f, 'status'),
    flowType: field(f, 'flowType'),
    requiresDiscovery: field(f, 'requiresDiscovery'),
    acceptedProviderId: field(f, 'acceptedProviderId'),
    paymentStatus: field(f, 'paymentStatus'),
    fullAddress: field(f, 'fullAddress') || field(f, 'addressLine'),
    location: field(f, 'location'),
  };
}

async function createOffer(session, jobId) {
  const offerId = `phase05_${Date.now()}`;
  const body = {
    fields: {
      jobId: { stringValue: jobId },
      providerId: { stringValue: session.uid },
      price: { doubleValue: 750 },
      amount: { doubleValue: 750 },
      status: { stringValue: 'pending' },
      note: { stringValue: 'Phase 05 live offer' },
      durationHours: { integerValue: '2' },
      warrantyDays: { integerValue: '30' },
      isTestData: { booleanValue: true },
      providerActorKey: { stringValue: 'supertest:provider' },
      createdAt: { timestampValue: new Date().toISOString() },
      updatedAt: { timestampValue: new Date().toISOString() },
    },
  };
  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/offers/${offerId}`,
    body,
    { Authorization: `Bearer ${session.token}` },
  );
  // Firestore create via PATCH may need different method — use documents:create
  return offerId;
}

async function createOfferPost(session, jobId, testRunId) {
  // Minimal fields required by firestore.rules isValidProviderOfferCreate.
  const body = {
    fields: {
      jobId: { stringValue: jobId },
      providerId: { stringValue: session.uid },
      price: { doubleValue: 750 },
      status: { stringValue: 'pending' },
      createdAt: { timestampValue: new Date().toISOString() },
      isTestData: { booleanValue: true },
      testRunId: { stringValue: testRunId || 'phase05' },
    },
  };
  const created = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/offers`,
    body,
    { Authorization: `Bearer ${session.token}` },
  );
  const name = created.name || '';
  const offerId = name.split('/').pop();
  if (!offerId) {
    throw new Error('offer create missing id: ' + JSON.stringify(created).slice(0, 300));
  }
  return offerId;
}

async function main() {
  if (!PASSWORD.trim()) throw new Error('CLEANZA_SUPERTEST_PASSWORD required');
  const session = await auth();
  const user = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const testRunId =
    field(user.fields, 'activeSuperTestRunId') ||
    field(user.fields, 'activeTestRunId') ||
    'phase05_live';

  const ev = {
    scenario: 'phase05_direct_happy_path',
    notes: [],
    result: 'FAIL',
  };

  await patchPersona(session, 'customer');
  const created = await callCallable(session, 'createCustomerJobRequest', {
    categoryId: 'elektrik',
    categoryName: 'Elektrik',
    serviceName: 'Priz / Anahtar Arızası',
    title: 'Phase 05 Doğrudan Hizmet',
    description: 'Priz çalışmıyor, doğrudan hizmet test işi Phase 05',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    addressLine: 'Atatürk Cad. No:1 Daire:5',
    fullAddress: 'Atatürk Cad. No:1 Daire:5, Alsancak, Konak, İzmir',
    isTestData: true,
    testRunId,
    isEmergency: false,
    phoneVerified: true,
    media: [
      {
        url: 'https://firebasestorage.googleapis.com/v0/b/cleanza-d4662.appspot.com/o/supertest%2Fphase05.jpg?alt=media',
        type: 'image',
        storagePath: 'supertest/phase05.jpg',
        fileName: 'phase05.jpg',
        contentType: 'image/jpeg',
        sizeBytes: 1024,
      },
    ],
  });
  const jobId = (created.result && created.result.jobId) || created.jobId;
  if (!jobId) throw new Error('create job failed: ' + JSON.stringify(created).slice(0, 400));
  ev.jobId = jobId;
  let job = await readJob(session, jobId);
  ev.afterCreate = job.status;
  ev.flowType = job.flowType;
  ev.requiresDiscovery = job.requiresDiscovery;
  ev.notes.push('created:' + job.status);

  if (job.requiresDiscovery === true || String(job.flowType || '').includes('discovery')) {
    ev.notes.push('BLOCKED: created discovery job instead of direct');
    ev.result = 'FAIL';
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(
      path.join(OUT, 'scenario-01-direct-happy.json'),
      JSON.stringify({ ...ev, writtenAt: new Date().toISOString() }, null, 2),
    );
    console.log(JSON.stringify(ev, null, 2));
    process.exit(1);
  }

  // Negative: out-of-order advance before pay
  try {
    await callCallable(session, 'advanceProviderWorkflow', {
      jobId,
      step: 'on_the_way',
    });
    ev.notes.push('NEGATIVE_FAIL: early advance allowed');
  } catch (e) {
    ev.notes.push('negative_early_advance_blocked');
  }

  await patchPersona(session, 'provider');
  // Ensure job visible/status for offers
  let offerId = null;
  try {
    offerId = await createOfferPost(session, jobId, testRunId);
    ev.offerId = offerId;
    ev.notes.push('offer_created:' + offerId);
  } catch (e) {
    ev.notes.push('offer_create_error:' + String(e.message || e).slice(0, 400));
    // Fallback: callable-less path failed — stop with PARTIAL if job created.
    job = await readJob(session, jobId);
    ev.afterCreateJob = job;
    ev.result = 'PARTIAL';
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(
      path.join(OUT, 'scenario-01-direct-happy.json'),
      JSON.stringify({ ...ev, writtenAt: new Date().toISOString() }, null, 2),
    );
    console.log(JSON.stringify(ev, null, 2));
    process.exit(2);
  }

  // Bump job to offer_received if still waiting
  job = await readJob(session, jobId);
  if (job.status === 'waiting_offers' || job.status === 'ready_for_offers') {
    try {
      await patchJson(
        `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}?updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
        {
          fields: {
            status: { stringValue: 'offer_received' },
            updatedAt: { timestampValue: new Date().toISOString() },
          },
        },
        { Authorization: `Bearer ${session.token}` },
      );
      ev.notes.push('status_patched_offer_received');
    } catch (e) {
      ev.notes.push('status_patch_skip:' + String(e.message || e).slice(0, 120));
    }
  }

  await patchPersona(session, 'customer');
  // Legal: generate + accept required customer offer docs (Phase 03 pattern)
  for (const documentType of [
    'customer_framework_agreement',
    'accepted_offer_record',
  ]) {
    try {
      const genRaw = await callCallable(session, 'generateLegalDocumentInstance', {
        documentType,
        isTestData: true,
        testRunId,
        transactionType: 'customer_offer_accept',
        protectedActionKey: 'customer_offer_accept',
        workspace: 'customer',
        actorKey: 'supertest:customer',
        projectId: jobId,
        parentJobId: jobId,
        offerId,
        scope: {
          jobId,
          projectId: jobId,
          offerId,
          providerId: session.uid,
        },
        requiredPartyUserIds: [session.uid],
        partyRoleByUserId: { [session.uid]: 'customer' },
        placeholderData: {
          'customer.fullName': 'Süper Test Müşteri',
          'provider.fullName': 'Süper Test Usta',
          'user.fullName': 'Süper Test Müşteri',
          'project.projectId': jobId,
          'workPackage.title': 'Phase 05 Doğrudan Hizmet',
          'offer.customerTotal': '750',
          contractDate: new Date().toISOString().slice(0, 10),
        },
        customerId: session.uid,
        providerId: session.uid,
        offerId,
        projectId: jobId,
        parentJobId: jobId,
      });
      const gen = genRaw.result || genRaw;
      if (gen.alreadyAccepted === true) {
        ev.notes.push('legal_already:' + documentType);
        continue;
      }
      const documentInstanceId = gen.documentInstanceId;
      const documentHash = gen.documentHash;
      if (!documentInstanceId || !documentHash) {
        ev.notes.push(
          'legal_gen_missing:' +
            documentType +
            ':' +
            JSON.stringify(gen).slice(0, 180),
        );
        continue;
      }
      const acc = await callCallable(session, 'acceptLegalDocument', {
        documentInstanceId,
        documentHash,
        action: 'accept',
      });
      ev.notes.push(
        'legal_accepted:' +
          documentType +
          ':' +
          ((acc.result && acc.result.acceptanceId) || acc.acceptanceId || 'ok'),
      );
    } catch (e) {
      ev.notes.push(
        'legal_error_' + documentType + ':' + String(e.message || e).slice(0, 220),
      );
    }
  }

  try {
    const accepted = await callCallable(session, 'acceptOfferForJob', {
      jobId,
      offerId,
      providerId: session.uid,
    });
    ev.accept = accepted.result || accepted;
    ev.notes.push('offer_accepted');
  } catch (e) {
    ev.notes.push('accept_error:' + String(e.message || e).slice(0, 300));
  }

  job = await readJob(session, jobId);
  ev.afterAccept = job.status;

  // Payment legal docs then mock pay
  for (const documentType of [
    'customer_framework_agreement',
    'payment_terms',
    'direct_service_agreement',
  ]) {
    try {
      const genRaw = await callCallable(session, 'generateLegalDocumentInstance', {
        documentType,
        isTestData: true,
        testRunId,
        transactionType: 'customer_payment_initiate',
        protectedActionKey: 'customer_payment_initiate',
        projectId: jobId,
        parentJobId: jobId,
        paymentId: jobId,
        offerId,
        requiredPartyUserIds: [session.uid],
        partyRoleByUserId: { [session.uid]: 'customer' },
        placeholderData: {
          'customer.fullName': 'Süper Test Müşteri',
          'provider.fullName': 'Süper Test Usta',
          'user.fullName': 'Süper Test Müşteri',
          'project.projectId': jobId,
          'workPackage.title': 'Phase 05 Doğrudan Hizmet',
          'offer.customerTotal': '750',
          contractDate: new Date().toISOString().slice(0, 10),
        },
      });
      const gen = genRaw.result || genRaw;
      if (gen.alreadyAccepted === true) {
        ev.notes.push('pay_legal_already:' + documentType);
        continue;
      }
      const documentInstanceId = gen.documentInstanceId;
      const documentHash = gen.documentHash;
      if (!documentInstanceId || !documentHash) continue;
      await callCallable(session, 'acceptLegalDocument', {
        documentInstanceId,
        documentHash,
        action: 'accept',
      });
      ev.notes.push('pay_legal_accepted:' + documentType);
    } catch (e) {
      ev.notes.push(
        'pay_legal_error_' + documentType + ':' + String(e.message || e).slice(0, 160),
      );
    }
  }

  try {
    const pay = await callCallable(session, 'markMockPaymentReceived', {
      jobId,
      offerId,
    });
    ev.payment = pay.result || pay;
    ev.notes.push('mock_paid');
  } catch (e) {
    ev.notes.push('pay_error:' + String(e.message || e).slice(0, 300));
  }

  job = await readJob(session, jobId);
  ev.afterPay = job.status;
  ev.addressBeforeTravel = job.fullAddress || job.location;

  await patchPersona(session, 'provider');
  const steps = ['on_the_way', 'arrived', 'started', 'completed'];
  ev.steps = [];
  for (const step of steps) {
    try {
      const r = await callCallable(session, 'advanceProviderWorkflow', {
        jobId,
        step,
        lat: 38.43,
        lng: 27.14,
      });
      const status = (r.result && r.result.status) || r.status;
      ev.steps.push({ step, status, ok: true });
      ev.notes.push('step_' + step + ':' + status);
    } catch (e) {
      ev.steps.push({ step, ok: false, error: String(e.message || e).slice(0, 250) });
      ev.notes.push('step_error_' + step);
      break;
    }
  }

  job = await readJob(session, jobId);
  ev.afterField = job.status;
  ev.addressAfterAssign = job.fullAddress || job.location;

  // OTP legal (customer_final_delivery) then provider confirmJobOtp
  await patchPersona(session, 'customer');
  const otpTransactionId = `otp_${jobId}_${Date.now()}`;
  for (const documentType of ['otp_acceptance_record', 'final_delivery_record']) {
    try {
      const genRaw = await callCallable(session, 'generateLegalDocumentInstance', {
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
          'workPackage.title': 'Phase 05 Doğrudan Hizmet',
          'offer.customerTotal': '750',
          otpTransactionId,
          contractDate: new Date().toISOString().slice(0, 10),
        },
        customerId: session.uid,
        providerId: session.uid,
      });
      const gen = genRaw.result || genRaw;
      if (gen.alreadyAccepted === true) {
        ev.notes.push('otp_legal_already:' + documentType);
        continue;
      }
      const documentInstanceId = gen.documentInstanceId;
      const documentHash = gen.documentHash;
      if (!documentInstanceId || !documentHash) {
        ev.notes.push(
          'otp_legal_gen_missing:' +
            documentType +
            ':' +
            JSON.stringify(gen).slice(0, 180),
        );
        continue;
      }
      await callCallable(session, 'acceptLegalDocument', {
        documentInstanceId,
        documentHash,
        action: 'accept',
      });
      ev.notes.push('otp_legal_accepted:' + documentType);
    } catch (e) {
      ev.notes.push(
        'otp_legal_error_' + documentType + ':' + String(e.message || e).slice(0, 220),
      );
    }
  }

  await patchPersona(session, 'provider');
  try {
    const otp = await callCallable(session, 'confirmJobOtp', {
      jobId,
      otp: '123456',
    });
    ev.otp = otp.result || otp;
    ev.notes.push('otp_completed');
  } catch (e) {
    ev.notes.push('otp_error:' + String(e.message || e).slice(0, 300));
  }

  job = await readJob(session, jobId);
  ev.finalStatus = job.status;

  // Negative out-of-order after complete
  try {
    await callCallable(session, 'advanceProviderWorkflow', {
      jobId,
      step: 'arrived',
    });
    ev.notes.push('NEGATIVE_FAIL: post-complete advance allowed');
  } catch (e) {
    ev.notes.push('negative_post_complete_blocked');
  }

  const stepOk = (ev.steps || []).filter((s) => s.ok).length >= 4;
  ev.result =
    ev.finalStatus === 'completed' &&
    stepOk &&
    ev.notes.includes('mock_paid') &&
    ev.notes.includes('otp_completed')
      ? 'PASS'
      : ev.afterPay === 'payment_received' && stepOk
        ? 'PARTIAL'
        : 'FAIL';

  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(
    path.join(OUT, 'scenario-01-direct-happy.json'),
    JSON.stringify({ ...ev, writtenAt: new Date().toISOString() }, null, 2),
  );
  console.log(JSON.stringify(ev, null, 2));
  if (ev.result === 'FAIL') process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
