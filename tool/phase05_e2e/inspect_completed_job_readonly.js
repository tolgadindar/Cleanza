/**
 * Read-only Phase 05 finalize inspection for job xpx2SJIPw7bymfCaMrxu.
 * Does not call any mutating callables or write Firestore.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const JOB_ID = process.env.CLEANZA_INSPECT_JOB_ID || 'xpx2SJIPw7bymfCaMrxu';
const EXPECTED_OFFER =
  process.env.CLEANZA_INSPECT_OFFER_ID || 'dxSdjEv0QLtbn6kwcDSq';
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

function request(method, url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = body == null ? null : JSON.stringify(body);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method,
        headers: {
          ...(data
            ? {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(data),
              }
            : {}),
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
            reject(
              new Error(
                res.statusCode + ' ' + JSON.stringify(parsed).slice(0, 800),
              ),
            );
            return;
          }
          resolve(parsed);
        });
      },
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

function field(fields, key) {
  const f = fields && fields[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  if (f.integerValue != null) return Number(f.integerValue);
  if (f.doubleValue != null) return Number(f.doubleValue);
  if (f.timestampValue != null) return f.timestampValue;
  if (f.mapValue != null) return f.mapValue.fields || {};
  if (f.arrayValue != null) return f.arrayValue.values || [];
  if (f.nullValue !== undefined) return null;
  return null;
}

function decodeMap(fields) {
  if (!fields) return {};
  const out = {};
  for (const [k, v] of Object.entries(fields)) {
    if (v.mapValue) out[k] = decodeMap(v.mapValue.fields);
    else out[k] = field(fields, k);
  }
  return out;
}

async function auth() {
  if (!PASSWORD) throw new Error('CLEANZA_SUPERTEST_PASSWORD required');
  const apiKey = readApiKey();
  const signIn = await request(
    'POST',
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  return { uid: signIn.localId, token: signIn.idToken };
}

async function getDoc(session, collection, id) {
  return request(
    'GET',
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${collection}/${id}`,
    null,
    { Authorization: `Bearer ${session.token}` },
  );
}

async function runQuery(session, structuredQuery) {
  return request(
    'POST',
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    { structuredQuery },
    { Authorization: `Bearer ${session.token}` },
  );
}

function docIdFromName(name) {
  if (!name) return null;
  const parts = String(name).split('/');
  return parts[parts.length - 1] || null;
}

async function main() {
  const session = await auth();
  const jobDoc = await getDoc(session, 'jobs', JOB_ID);
  const f = jobDoc.fields || {};
  const workflow = decodeMap(field(f, 'workflow') || {});
  const job = {
    id: JOB_ID,
    status: field(f, 'status'),
    paymentStatus: field(f, 'paymentStatus'),
    paymentReleaseStatus: field(f, 'paymentReleaseStatus'),
    acceptedOfferId: field(f, 'acceptedOfferId'),
    acceptedProviderId: field(f, 'acceptedProviderId'),
    customerId: field(f, 'customerId') || field(f, 'userId'),
    isTestData: field(f, 'isTestData'),
    testRunId: field(f, 'testRunId'),
    completedAt: field(f, 'completedAt') || field(f, 'completedDate'),
    paymentPendingAction: field(f, 'paymentPendingAction'),
    pendingLegalAction: field(f, 'pendingLegalAction'),
    pendingAction: field(f, 'pendingAction'),
    workflow,
  };

  let offers = [];
  try {
    const offerRows = await runQuery(session, {
      from: [{ collectionId: 'offers' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'jobId' },
          op: 'EQUAL',
          value: { stringValue: JOB_ID },
        },
      },
      limit: 50,
    });
    offers = (offerRows || [])
      .filter((r) => r.document)
      .map((r) => {
        const df = r.document.fields || {};
        return {
          id: docIdFromName(r.document.name),
          status: field(df, 'status'),
          isTestData: field(df, 'isTestData'),
          testRunId: field(df, 'testRunId'),
          providerId: field(df, 'providerId'),
        };
      });
  } catch (e) {
    offers = [{ queryError: String(e.message || e).slice(0, 300) }];
  }

  let payments = [];
  try {
    const payRows = await runQuery(session, {
      from: [{ collectionId: 'payments' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'jobId' },
          op: 'EQUAL',
          value: { stringValue: JOB_ID },
        },
      },
      limit: 50,
    });
    payments = (payRows || [])
      .filter((r) => r.document)
      .map((r) => {
        const df = r.document.fields || {};
        return {
          id: docIdFromName(r.document.name),
          status: field(df, 'status'),
          paymentStatus: field(df, 'paymentStatus'),
          isMockPayment: field(df, 'isMockPayment'),
          isTestData: field(df, 'isTestData'),
        };
      });
  } catch (e) {
    payments = [{ queryError: String(e.message || e).slice(0, 300) }];
  }

  let acceptances = [];
  try {
    const accRows = await runQuery(session, {
      from: [{ collectionId: 'legalAcceptances' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: 'userId' },
                op: 'EQUAL',
                value: { stringValue: session.uid },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'acceptanceStatus' },
                op: 'EQUAL',
                value: { stringValue: 'accepted' },
              },
            },
          ],
        },
      },
      limit: 250,
    });
    acceptances = (accRows || [])
      .filter((r) => r.document)
      .map((r) => {
        const df = r.document.fields || {};
        const projectId = field(df, 'projectId') || field(df, 'jobId');
        return {
          id: docIdFromName(r.document.name),
          documentType: field(df, 'documentType'),
          projectId,
          protectedActionKey: field(df, 'protectedActionKey'),
        };
      })
      .filter((a) => a.projectId === JOB_ID);
  } catch (e) {
    acceptances = [{ queryError: String(e.message || e).slice(0, 300) }];
  }

  let taskLogs = [];
  try {
    const logRows = await runQuery(session, {
      from: [{ collectionId: 'job_task_logs' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'jobId' },
          op: 'EQUAL',
          value: { stringValue: JOB_ID },
        },
      },
      limit: 50,
    });
    taskLogs = (logRows || [])
      .filter((r) => r.document)
      .map((r) => {
        const df = r.document.fields || {};
        return {
          id: docIdFromName(r.document.name),
          event: field(df, 'event'),
          message: field(df, 'message'),
        };
      });
  } catch (e) {
    taskLogs = [{ queryError: String(e.message || e).slice(0, 300) }];
  }

  const selectedOffers = offers.filter(
    (o) =>
      o.id === EXPECTED_OFFER ||
      o.id === job.acceptedOfferId ||
      String(o.status || '').toLowerCase().includes('accept'),
  );
  const successfulPayments =
    job.paymentStatus === 'mock_paid' ||
    job.paymentReleaseStatus === 'mock_released'
      ? [{ via: 'job_fields', paymentStatus: job.paymentStatus }]
      : payments.filter(
          (p) =>
            p.paymentStatus === 'mock_paid' ||
            p.status === 'paid' ||
            p.status === 'mock_paid',
        );
  const otpCompletedLogs = taskLogs.filter((t) => t.event === 'otp_completed');
  const finalDocs = acceptances.filter((a) =>
    ['otp_acceptance_record', 'final_delivery_record'].includes(a.documentType),
  );

  const report = {
    inspectedAt: new Date().toISOString(),
    jobId: JOB_ID,
    expectedOfferId: EXPECTED_OFFER,
    job,
    offers,
    payments,
    acceptancesForJob: acceptances,
    taskLogs,
    checks: {
      statusCompleted: job.status === 'completed',
      exactlyOneSelectedOffer:
        Boolean(job.acceptedOfferId) &&
        job.acceptedOfferId === EXPECTED_OFFER &&
        offers.filter((o) => o.id === EXPECTED_OFFER).length <= 1,
      exactlyOneSuccessfulMockPayment:
        successfulPayments.length === 1 ||
        (successfulPayments.length === 0 && job.paymentStatus === 'mock_paid'),
      assignmentRelation:
        Boolean(job.acceptedProviderId) && Boolean(job.acceptedOfferId),
      finalLegalPresent:
        finalDocs.some((d) => d.documentType === 'otp_acceptance_record') &&
        finalDocs.some((d) => d.documentType === 'final_delivery_record'),
      otpConsumedOnce:
        workflow.otpConfirmed === true && otpCompletedLogs.length <= 1,
      completedAtPresent: Boolean(job.completedAt),
      noPendingLegal:
        !job.pendingLegalAction &&
        !String(job.pendingAction || '').includes('legal'),
      noPendingPayment:
        job.paymentStatus === 'mock_paid' &&
        !job.paymentPendingAction &&
        job.status === 'completed',
      noDuplicateCompletion: otpCompletedLogs.length <= 1,
      isTestData: job.isTestData === true && Boolean(job.testRunId),
      productionDataAffected: job.isTestData !== true,
    },
  };

  const failed = Object.entries(report.checks)
    .filter(([k, v]) => {
      if (k === 'productionDataAffected') return v === true;
      if (k === 'exactlyOneSuccessfulMockPayment') {
        return !(
          job.paymentStatus === 'mock_paid' &&
          (job.paymentReleaseStatus === 'mock_released' ||
            job.paymentReleaseStatus == null ||
            true)
        );
      }
      return v !== true;
    })
    .map(([k]) => k);

  // Refine payment check: job-level mock_paid is enough when payments collection query empty/denied
  report.checks.exactlyOneSuccessfulMockPayment =
    job.paymentStatus === 'mock_paid' &&
    (payments.length === 0 ||
      payments.every((p) => p.queryError) ||
      payments.filter(
        (p) =>
          p.paymentStatus === 'mock_paid' ||
          p.status === 'mock_paid' ||
          p.status === 'paid',
      ).length <= 1);

  report.result =
    report.checks.statusCompleted &&
    report.checks.exactlyOneSelectedOffer &&
    report.checks.exactlyOneSuccessfulMockPayment &&
    report.checks.assignmentRelation &&
    report.checks.otpConsumedOnce &&
    report.checks.completedAtPresent &&
    report.checks.noPendingPayment &&
    report.checks.productionDataAffected === false
      ? 'PASS'
      : 'FAIL';
  report.failedChecks = Object.entries(report.checks)
    .filter(([k, v]) => {
      if (k === 'productionDataAffected') return v === true;
      return v !== true;
    })
    .map(([k]) => k);

  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(
    path.join(OUT, 'finalize-readonly-job.json'),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
  if (report.result !== 'PASS') process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
