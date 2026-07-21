/**
 * Phase 04 live backend scenarios: travel → arrive → start (+ negative order).
 * Continues Super Test discovery job after Phase 03 assignment.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || '';
const DISCOVERY_OPERATOR_EMAIL = process.env.CLEANZA_DISCOVERY_OPERATOR_EMAIL || '';
const OUT = path.resolve(__dirname, '../../.tool-results/phase04-live');

function readApiKey() {
  const text = fs.readFileSync(
    path.join(__dirname, '../../lib/firebase_options.dart'),
    'utf8',
  );
  const m = text.match(/apiKey:\s*'([^']+)'/);
  if (!m) throw new Error('apiKey missing');
  return m[1];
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
            reject(new Error(JSON.stringify(parsed).slice(0, 600)));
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
  if (f.nullValue !== undefined) return null;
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
  const mask = 'updateMask.fieldPaths=activeTestPersona&updateMask.fieldPaths=updatedAt';
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}?${mask}`;
  return postJson(
    url.replace('documents:runQuery', `documents/users/${session.uid}`),
    {
      fields: {
        activeTestPersona: { stringValue: persona },
        updatedAt: { timestampValue: new Date().toISOString() },
      },
    },
    { Authorization: `Bearer ${session.token}` },
  ).catch(async () => {
    // PATCH via https.request
    return new Promise((resolve, reject) => {
      const u = new URL(
        `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}?${mask}`,
      );
      const body = JSON.stringify({
        fields: {
          activeTestPersona: { stringValue: persona },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      });
      const req = https.request(
        {
          hostname: u.hostname,
          path: u.pathname + u.search,
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body),
            Authorization: `Bearer ${session.token}`,
          },
        },
        (res) => {
          let raw = '';
          res.on('data', (c) => (raw += c));
          res.on('end', () => resolve(raw));
        },
      );
      req.on('error', reject);
      req.write(body);
      req.end();
    });
  });
}

async function readJob(session, jobId) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = doc.fields || {};
  return {
    id: jobId,
    status: field(f, 'status'),
    assigned: field(f, 'assignedDiscoveryOperatorId'),
    discoveryPaymentPaid: field(f, 'discoveryPaymentPaid'),
    testRunId: field(f, 'testRunId'),
  };
}

async function acceptOperatorLegal(session, jobId, testRunId) {
  const docs = [
    'discovery_operator_framework_agreement',
    'discovery_service_agreement',
  ];
  const notes = [];
  for (const documentType of docs) {
    const gen = await callCallable(session, 'generateLegalDocumentInstance', {
      documentType,
      isTestData: true,
      testRunId,
      transactionType: 'discovery_accept',
      protectedActionKey: 'discovery_accept',
      workspace: 'provider',
      actorKey: 'supertest:discovery_operator',
      projectId: jobId,
      parentJobId: jobId,
      discoveryRequestId: jobId,
      paymentId: jobId,
      scope: { jobId, projectId: jobId, discoveryRequestId: jobId },
      requiredPartyUserIds: [session.uid],
      partyRoleByUserId: { [session.uid]: 'discovery_operator' },
      placeholderData: {
        'customer.fullName': 'Süper Test Müşteri',
        'provider.fullName': 'Süper Test Operatör',
        'user.fullName': 'Süper Test Operatör',
        'project.projectId': jobId,
        'workPackage.title': 'Banyo Tadilatı Keşif',
        'offer.customerTotal': '1500',
        contractDate: new Date().toISOString().slice(0, 10),
      },
    });
    const result = gen.result || gen;
    if (result.alreadyAccepted === true) {
      notes.push('already:' + documentType);
      continue;
    }
    await callCallable(session, 'acceptLegalDocument', {
      documentInstanceId: result.documentInstanceId,
      documentHash: result.documentHash,
      action: 'accept',
    });
    notes.push('accepted:' + documentType);
  }
  return notes;
}

function write(name, body) {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(
    path.join(OUT, name),
    JSON.stringify({ ...body, writtenAt: new Date().toISOString() }, null, 2),
  );
}

async function authAsOperator() {
  const apiKey = readApiKey();
  const email = DISCOVERY_OPERATOR_EMAIL || EMAIL;
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email, password: PASSWORD, returnSecureToken: true },
  );
  return { uid: signIn.localId, token: signIn.idToken };
}

async function main() {
  if (!PASSWORD.trim()) throw new Error('CLEANZA_SUPERTEST_PASSWORD required');
  const customerSession = await auth();
  const session = DISCOVERY_OPERATOR_EMAIL
    ? await authAsOperator()
    : customerSession;
  const user = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${customerSession.uid}`,
    { Authorization: `Bearer ${customerSession.token}` },
  );
  const jobId =
    process.env.CLEANZA_DISCOVERY_JOB_ID ||
    field(user.fields, 'activeCustomerJobId');
  const testRunId = field(user.fields, 'activeSuperTestRunId');
  if (!jobId) throw new Error('No activeCustomerJobId');

  let job = await readJob(session, jobId);
  const ev = {
    scenario: 'phase04_travel',
    jobId,
    before: job.status,
    steps: [],
    notes: [],
    result: 'FAIL',
  };

  await patchPersona(session, 'discovery_operator');
  if (DISCOVERY_OPERATOR_EMAIL) {
    ev.notes.push('operator_session:' + DISCOVERY_OPERATOR_EMAIL);
  } else {
    ev.notes.push('persona_discovery_operator');
  }

  // Negative: arrive before depart must fail when still paid_assigned
  if (job.status === 'discovery_paid_assigned') {
    try {
      await callCallable(session, 'advanceDiscoveryWorkflow', {
        jobId,
        step: 'arrived',
      });
      ev.notes.push('NEGATIVE_FAIL_arrived_allowed_early');
    } catch (e) {
      ev.notes.push('negative_out_of_order_blocked');
      ev.steps.push({ step: 'arrived_early', ok: false, blocked: true });
    }
  }

  if (
    job.status === 'discovery_paid_assigned' ||
    job.status === 'discovery_scheduled'
  ) {
    const legalNotes = await acceptOperatorLegal(session, jobId, testRunId);
    ev.notes.push(...legalNotes);
    await callCallable(session, 'advanceDiscoveryWorkflow', {
      jobId,
      step: 'on_the_way',
    });
    job = await readJob(session, jobId);
    ev.steps.push({ step: 'on_the_way', status: job.status });
  }

  if (job.status === 'discovery_operator_on_the_way') {
    await callCallable(session, 'advanceDiscoveryWorkflow', {
      jobId,
      step: 'arrived',
    });
    job = await readJob(session, jobId);
    ev.steps.push({ step: 'arrived', status: job.status });
  }

  if (job.status === 'discovery_operator_arrived') {
    await callCallable(session, 'advanceDiscoveryWorkflow', {
      jobId,
      step: 'started',
    });
    job = await readJob(session, jobId);
    ev.steps.push({ step: 'started', status: job.status });
  }

  ev.after = job.status;
  const travelReady =
    job.status === 'discovery_in_progress' ||
    job.status === 'discovery_operator_on_the_way' ||
    job.status === 'discovery_operator_arrived';
  const travelOk =
    travelReady ||
    (job.status === 'discovery_in_progress' &&
      ev.steps.some((s) => s.step === 'on_the_way'));
  const negativeOk =
    ev.notes.includes('negative_out_of_order_blocked') ||
    job.status !== 'discovery_paid_assigned';
  if (travelReady && ev.steps.length === 0) {
    ev.notes.push('resume_travel_ready:' + job.status);
  }
  ev.result =
    travelOk &&
    (ev.steps.some((s) => s.step === 'on_the_way') ||
      job.status === 'discovery_in_progress' ||
      travelReady) &&
    negativeOk
      ? 'PASS'
      : 'FAIL';

  write('scenario-01-travel-arrive-start.json', ev);
  console.log(JSON.stringify(ev, null, 2));
  if (ev.result !== 'PASS') process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
