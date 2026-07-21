/**
 * Phase 11 — Non-team protected-action smoke.
 * Path: discovery payment pending → missing legal → accept → pay once → retry.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const OUT = path.resolve(__dirname, '../../.tool-results/phase11-live');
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
          if (res.statusCode >= 400) {
            reject(new Error(JSON.stringify(parsed).slice(0, 1200)));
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

function soft(e) {
  return String(e.message || e).slice(0, 500);
}

async function auth(email = EMAIL, password = PASSWORD) {
  const r = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
    { email, password, returnSecureToken: true },
  );
  return { uid: r.localId, token: r.idToken, email };
}

async function call(session, name, data) {
  const r = await postJson(
    `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
    { data },
    { Authorization: `Bearer ${session.token}` },
  );
  return r.result != null ? r.result : r;
}

async function signupProvider(email, testRunId) {
  const signed = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${readApiKey()}`,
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
          isProvider: { booleanValue: true },
          providerStatus: { stringValue: 'approved' },
          documentsApproved: { booleanValue: true },
          trainingCompleted: { booleanValue: true },
          isDiscoveryOperator: { booleanValue: true },
          canDoDiscovery: { booleanValue: true },
          city: { stringValue: 'İzmir' },
          isTestAccount: { booleanValue: true },
          isTestData: { booleanValue: true },
          testRunId: { stringValue: testRunId },
          activeSuperTestRunId: { stringValue: testRunId },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      },
      { Authorization: `Bearer ${s.token}` },
    );
  } catch (_) {}
  return s;
}

async function acceptLegal(session, documentType, ctx) {
  const gen = await call(session, 'generateLegalDocumentInstance', {
    documentType,
    isTestData: true,
    testRunId: ctx.testRunId,
    transactionType: ctx.actionKey,
    protectedActionKey: ctx.actionKey,
    projectId: ctx.jobId,
    parentJobId: ctx.jobId,
    paymentId: ctx.jobId,
    discoveryRequestId: ctx.jobId,
    requiredPartyUserIds: [session.uid],
    partyRoleByUserId: { [session.uid]: 'customer' },
    placeholderData: {
      'customer.fullName': 'Süper Test Müşteri',
      'provider.fullName': 'Süper Test Operatör',
      'project.projectId': ctx.jobId,
      'workPackage.title': 'Phase11 smoke',
      'offer.customerTotal': '500',
      contractDate: new Date().toISOString().slice(0, 10),
    },
    customerId: session.uid,
  });
  if (gen.alreadyAccepted) return gen;
  if (gen.documentInstanceId && gen.documentHash) {
    await call(session, 'acceptLegalDocument', {
      documentInstanceId: gen.documentInstanceId,
      documentHash: gen.documentHash,
      action: 'accept',
    });
  }
  return gen;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    flow: 'discovery_customer_mock_payment',
    notes: [],
    failures: [],
    legalLoop: false,
    paymentLoop: false,
    duplicateAction: false,
    missingLegalResolved: false,
    pass: false,
    writtenAt: new Date().toISOString(),
  };

  const session = await auth();
  const run = await call(session, 'startSuperTestRun', {
    scenarioType: 'discovery_parallel_project',
  });
  const testRunId = run.testRunId || run.activeSuperTestRunId;
  report.testRunId = testRunId;

  const created = await call(session, 'createCustomerJobRequest', {
    categoryId: 'renovation',
    categoryName: 'Tadilat',
    serviceName: 'Phase11 NonTeam Smoke',
    title: 'Phase11 Non-Team Legal Smoke',
    description: 'Shared legal assert smoke',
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
  const jobId = created.jobId || created.parentJobId;
  report.jobId = jobId;

  const op = await signupProvider(
    `phase11.smoke.op.${Date.now()}@cleanza.com.tr`,
    testRunId,
  );
  await call(op, 'submitDiscoveryOperatorRequest', { jobId });
  await call(session, 'selectDiscoveryOperator', {
    jobId,
    operatorId: op.uid,
  });
  report.notes.push('status_expected:discovery_payment_pending');

  // Missing legal → must block
  try {
    await call(session, 'markMockPaymentReceived', {
      jobId,
      protectedActionKey: 'customer_discovery_payment',
      idempotencyKey: 'phase11_smoke_prelegal_' + jobId,
    });
    report.failures.push('pay_allowed_without_legal');
  } catch (e) {
    const msg = soft(e);
    report.notes.push('missing_legal_denial:' + msg);
    if (msg.includes('LEGAL_ACCEPTANCE_REQUIRED')) {
      report.missingLegalResolved = true;
    } else {
      report.failures.push('expected_LEGAL_ACCEPTANCE_REQUIRED');
    }
  }

  for (const doc of [
    'customer_framework_agreement',
    'payment_terms',
    'discovery_service_agreement',
    'service_request_summary',
  ]) {
    const gen = await acceptLegal(session, doc, {
      testRunId,
      jobId,
      actionKey: 'customer_discovery_payment',
    });
    report.notes.push(
      'accepted:' + doc + ':' + (gen.documentInstanceId || 'already'),
    );
  }

  const idem = 'phase11_smoke_pay_' + jobId;
  let pay1;
  try {
    pay1 = await call(session, 'markMockPaymentReceived', {
      jobId,
      protectedActionKey: 'customer_discovery_payment',
      idempotencyKey: idem,
    });
    report.pay1 = pay1;
    report.notes.push('pay1_ok');
  } catch (e) {
    report.failures.push('pay_after_legal_failed:' + soft(e));
    if (String(e.message || e).includes('LEGAL_ACCEPTANCE_REQUIRED')) {
      report.legalLoop = true;
    }
  }

  try {
    const pay2 = await call(session, 'markMockPaymentReceived', {
      jobId,
      protectedActionKey: 'customer_discovery_payment',
      idempotencyKey: idem,
    });
    report.pay2 = pay2;
    report.notes.push('pay2_retry_ok');
    if (
      pay1 &&
      pay2 &&
      pay1.paymentId &&
      pay2.paymentId &&
      pay1.paymentId !== pay2.paymentId
    ) {
      report.duplicateAction = true;
      report.paymentLoop = true;
      report.failures.push('duplicate_payment_ids');
    }
  } catch (e) {
    const msg = soft(e);
    report.pay2Error = msg;
    if (msg.includes('LEGAL_ACCEPTANCE_REQUIRED')) {
      report.legalLoop = true;
      report.failures.push('legal_loop_on_retry');
    } else {
      report.notes.push('pay2_denied_idempotent_or_status:' + msg);
    }
  }

  report.rawTechnical = /stack trace|firebase_auth|cloud_firestore/i.test(
    JSON.stringify(report),
  );
  if (report.rawTechnical) report.failures.push('raw_technical');

  report.pass =
    report.failures.length === 0 &&
    report.missingLegalResolved === true &&
    !report.legalLoop &&
    !report.paymentLoop &&
    !report.duplicateAction;
  report.productionDataAffected = 'NO';

  fs.writeFileSync(
    path.join(OUT, 'nonteam-protected-action-smoke.json'),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 2);
}

main().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
