/**
 * Phase 04 live: submit discovery report + customer execution model / revision.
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
const FORCE_REVISION = process.env.PHASE04_FORCE_REVISION === '1';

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
            reject(new Error(JSON.stringify(parsed).slice(0, 700)));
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
  if (f.arrayValue && Array.isArray(f.arrayValue.values)) {
    return f.arrayValue.values.map((v) => {
      if (v.stringValue != null) return v.stringValue;
      return null;
    });
  }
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

function patchPersona(session, persona) {
  return new Promise((resolve, reject) => {
    const mask =
      'updateMask.fieldPaths=activeTestPersona&updateMask.fieldPaths=updatedAt';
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
}

async function readJob(session, jobId) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = doc.fields || {};
  return {
    status: field(f, 'status'),
    discoveryStatus: field(f, 'discoveryStatus'),
    customerActionType: field(f, 'customerActionType'),
    childJobIds: field(f, 'childJobIds') || [],
  };
}

function photo(group) {
  return [
    {
      url: `https://example.com/phase04/${group}.jpg`,
      captureType: 'photo',
      mediaType: 'photo',
      groupId: group,
    },
  ];
}

async function authEmail(email) {
  const apiKey = readApiKey();
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email, password: PASSWORD, returnSecureToken: true },
  );
  return { uid: signIn.localId, token: signIn.idToken };
}

async function main() {
  if (!PASSWORD.trim()) throw new Error('CLEANZA_SUPERTEST_PASSWORD required');
  const customerSession = await auth();
  const operatorSession = DISCOVERY_OPERATOR_EMAIL
    ? await authEmail(DISCOVERY_OPERATOR_EMAIL)
    : customerSession;
  const user = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${customerSession.uid}`,
    { Authorization: `Bearer ${customerSession.token}` },
  );
  const jobId =
    process.env.CLEANZA_DISCOVERY_JOB_ID ||
    field(user.fields, 'activeCustomerJobId');
  let job = await readJob(customerSession, jobId);
  const ev = {
    scenario: 'phase04_report_decision',
    jobId,
    before: job.status,
    notes: [],
    result: 'FAIL',
  };

  // Resume if report already submitted (idempotent path).
  if (
    job.status === 'execution_model_selection_pending' ||
    String(job.status || '').includes('workplan')
  ) {
    ev.notes.push('resume_after_report:' + job.status);
    ev.afterReport = job.status;
  } else {
    await patchPersona(operatorSession, 'discovery_operator');
    if (job.status !== 'discovery_in_progress') {
      ev.notes.push('unexpected_status_before_report:' + job.status);
    }

    const report = {
      formAnswers: {
        room_count: '1',
        surface_type: 'tile',
      },
      selectedTrades: [
        { tradeKey: 'plumbing', label: 'Tesisat', categoryName: 'Tesisat' },
        { tradeKey: 'tiling', label: 'Fayans', categoryName: 'Fayans' },
      ],
      requiredTradeKeys: ['plumbing', 'tiling'],
      requiredTrades: ['plumbing', 'tiling'],
      tradeKeys: ['plumbing', 'tiling'],
      mediaByGroup: {
        general_area: photo('general_area'),
        problem_area: photo('problem_area'),
        measurement_proof: photo('measurement_proof'),
      },
      executionModelExplanation: {
        stepByStepExplained: true,
        teamModelExplained: true,
        paymentDifferenceExplained: true,
        customerWillChooseInApp: true,
        operatorNote:
          'Müşteriye adım adım ve ekip modelleri canlıda anlatıldı.',
      },
      customerSummary: {
        title: 'Keşif Raporu Özeti',
        notes: 'Phase 04 live report',
      },
    };

    const submit = await callCallable(
      operatorSession,
      'submitDiscoveryReportWithWorkplan',
      { jobId, report },
    );
    ev.submit = submit.result || submit;
    job = await readJob(customerSession, jobId);
    ev.afterReport = job.status;
    ev.notes.push('report_submitted:' + job.status);
    ev.notes.push('child_count:' + (job.childJobIds || []).length);
  }

  await patchPersona(customerSession, 'customer');

  // If children missing from earlier string-trades bug, regenerate drafts.
  job = await readJob(customerSession, jobId);
  if (
    (!job.childJobIds || job.childJobIds.length === 0) &&
    job.status === 'execution_model_selection_pending'
  ) {
    try {
      const regen = await callCallable(customerSession, 'regenerateWorkPlanDrafts', {
        parentJobId: jobId,
      });
      ev.regen = regen.result || regen;
      ev.notes.push(
        'regenerated_children:' +
          ((ev.regen && ev.regen.childJobIds && ev.regen.childJobIds.length) ||
            0),
      );
      job = await readJob(customerSession, jobId);
    } catch (e) {
      ev.notes.push('regen_error:' + String(e.message || e).slice(0, 300));
    }
  }

  if (FORCE_REVISION) {
    const rev = await callCallable(customerSession, 'requestWorkPlanRevision', {
      parentJobId: jobId,
      reason: 'scope_change',
      note: 'Phase 04 live revision decision',
    });
    ev.decision = rev.result || rev;
    ev.notes.push('revision_requested');
  } else {
    try {
      const decision = await callCallable(
        customerSession,
        'selectCustomerExecutionModel',
        {
          parentJobId: jobId,
          model: 'step_by_step',
        },
      );
      ev.decision = decision.result || decision;
      ev.notes.push('execution_model_selected');
    } catch (e) {
      ev.notes.push('decision_error:' + String(e.message || e).slice(0, 300));
      // Fallback: customer revision is a valid Phase 04 decision.
      try {
        const rev = await callCallable(customerSession, 'requestWorkPlanRevision', {
          parentJobId: jobId,
          reason: 'need_clarification',
          note: 'Phase 04 live revision after model-select block',
        });
        ev.decision = rev.result || rev;
        ev.notes.push('revision_requested_fallback');
      } catch (e2) {
        ev.notes.push(
          'revision_error:' + String(e2.message || e2).slice(0, 300),
        );
      }
    }
  }

  job = await readJob(customerSession, jobId);
  ev.afterDecision = job.status;
  ev.customerActionType = job.customerActionType;
  const decided =
    ev.notes.includes('execution_model_selected') ||
    ev.notes.includes('revision_requested') ||
    ev.notes.includes('revision_requested_fallback');
  const reportOk =
    ev.afterReport === 'execution_model_selection_pending' ||
    String(ev.afterReport || '').includes('workplan') ||
    String(ev.afterReport || '').includes('execution') ||
    ev.notes.some((n) => String(n).startsWith('resume_after_report:'));
  ev.result = reportOk && decided ? 'PASS' : reportOk ? 'PARTIAL' : 'FAIL';

  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(
    path.join(OUT, 'scenario-02-report-decision.json'),
    JSON.stringify({ ...ev, writtenAt: new Date().toISOString() }, null, 2),
  );
  console.log(JSON.stringify(ev, null, 2));
  if (ev.result === 'FAIL') process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
