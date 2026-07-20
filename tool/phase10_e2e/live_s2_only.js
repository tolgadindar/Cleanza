/**
 * Isolated Phase 10 Scenario 2 — correction lifecycle.
 * Run: node tool/phase10_e2e/live_s2_only.js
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
  return null;
}

async function auth() {
  const r = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  return { uid: r.body.localId, token: r.body.idToken };
}

async function callable(session, name, data) {
  const r = await postJson(
    `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
    { data },
    { Authorization: `Bearer ${session.token}` },
  );
  if (r.body && r.body.error) {
    throw new Error(r.body.error.message || JSON.stringify(r.body.error));
  }
  if (r.status >= 400) {
    throw new Error(JSON.stringify(r.body).slice(0, 400));
  }
  return r.body.result || r.body;
}

async function acceptLegal(session, documentType, jobId, testRunId, actionKey, offerId) {
  const gen = await callable(session, 'generateLegalDocumentInstance', {
    documentType,
    isTestData: true,
    testRunId,
    transactionType: actionKey,
    protectedActionKey: actionKey,
    projectId: jobId,
    parentJobId: jobId,
    paymentId: jobId,
    offerId,
    scope: { jobId, projectId: jobId, parentJobId: jobId, offerId },
    requiredPartyUserIds: [session.uid],
    partyRoleByUserId: { [session.uid]: 'customer' },
    placeholderData: {
      'customer.fullName': 'Süper Test Müşteri',
      'provider.fullName': 'Süper Test Usta',
      'user.fullName': 'Süper Test Müşteri',
      'project.projectId': jobId,
      'workPackage.title': 'Phase 10',
      'offer.customerTotal': '800',
      contractDate: new Date().toISOString().slice(0, 10),
    },
    customerId: session.uid,
    providerId: session.uid,
  });
  if (gen.documentInstanceId && gen.documentHash) {
    await callable(session, 'acceptLegalDocument', {
      documentInstanceId: gen.documentInstanceId,
      documentHash: gen.documentHash,
      action: 'accept',
    });
  }
  return gen;
}

async function main() {
  await new Promise((r) => setTimeout(r, 3000));
  const session = await auth();
  const user = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const testRunId =
    field(user.body.fields, 'activeSuperTestRunId') || `phase10_s2_${Date.now()}`;

  const created = await callable(session, 'createCustomerJobRequest', {
    categoryId: 'temizlik',
    categoryName: 'Temizlik',
    serviceName: 'Ev Temizliği',
    title: 'Phase 10 S2 only',
    description: 'correction only',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    addressLine: 'S2 Cad',
    fullAddress: 'S2 Cad Alsancak',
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
  const offerCreated = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/offers`,
    {
      fields: {
        jobId: { stringValue: jobId },
        providerId: { stringValue: session.uid },
        price: { doubleValue: 800 },
        status: { stringValue: 'pending' },
        createdAt: { timestampValue: new Date().toISOString() },
        isTestData: { booleanValue: true },
        testRunId: { stringValue: testRunId },
      },
    },
    { Authorization: `Bearer ${session.token}` },
  );
  const offerId = offerCreated.body.name.split('/').pop();
  for (const d of ['customer_framework_agreement', 'accepted_offer_record']) {
    await acceptLegal(session, d, jobId, testRunId, 'customer_offer_accept', offerId);
  }
  await callable(session, 'acceptOfferForJob', {
    jobId,
    offerId,
    providerId: session.uid,
  });
  for (const d of [
    'customer_framework_agreement',
    'payment_terms',
    'direct_service_agreement',
  ]) {
    await acceptLegal(session, d, jobId, testRunId, 'customer_payment_initiate', offerId);
  }
  await callable(session, 'markMockPaymentReceived', { jobId, offerId });
  await callable(session, 'advanceProviderWorkflow', {
    jobId,
    step: 'on_the_way',
    lat: 38.4,
    lng: 27.1,
  });
  await callable(session, 'advanceProviderWorkflow', { jobId, step: 'arrived' });
  await callable(session, 'advanceProviderWorkflow', { jobId, step: 'started' });
  await callable(session, 'recordJobEvidenceStage', {
    jobId,
    evidenceStage: 'before',
    mediaUrl: `supertest://${jobId}/b`,
  });
  await callable(session, 'recordJobEvidenceStage', {
    jobId,
    evidenceStage: 'after',
    mediaUrl: `supertest://${jobId}/a`,
  });
  await callable(session, 'advanceProviderWorkflow', { jobId, step: 'completed' });
  const corr = await callable(session, 'requestJobCorrection', {
    jobId,
    reason: 'eksik',
    requiredItems: ['x'],
  });
  await callable(session, 'submitJobCorrection', {
    jobId,
    correctionId: corr.correctionId,
    notes: 'ok',
  });
  const approved = await callable(session, 'approveJobQualityReview', { jobId });
  const out = {
    pass: approved.status === 'otp_pending',
    jobId,
    correctionId: corr.correctionId,
    status: approved.status,
    writtenAt: new Date().toISOString(),
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 's2-isolated.json'), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out));
  process.exit(out.pass ? 0 : 1);
}

main().catch((e) => {
  console.error(String(e.message || e));
  process.exit(1);
});
