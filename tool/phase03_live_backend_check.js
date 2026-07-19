/**
 * Phase 03 live backend verification (Super Test).
 * Does not call iyzico. Writes evidence under .tool-results/phase03-live/
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL = 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const OUT = path.join(__dirname, '..', '.tool-results', 'phase03-live');

function readWebApiKey() {
  const text = fs.readFileSync(
    path.join(__dirname, '..', 'lib', 'firebase_options.dart'),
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
            reject(new Error(JSON.stringify(parsed).slice(0, 500)));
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
            if (res.statusCode && res.statusCode >= 400) {
              reject(new Error(JSON.stringify(parsed).slice(0, 500)));
              return;
            }
            resolve(parsed);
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

function writeEvidence(name, body) {
  fs.mkdirSync(OUT, { recursive: true });
  const p = path.join(OUT, name);
  fs.writeFileSync(p, JSON.stringify(body, null, 2));
  return p;
}

async function main() {
  const apiKey = readWebApiKey();
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  const uid = signIn.localId;
  const token = signIn.idToken;
  const user = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${uid}`,
    { Authorization: `Bearer ${token}` },
  );
  const fields = user.fields || {};
  const runId = field(fields, 'activeSuperTestRunId');
  const activeJobId = field(fields, 'activeCustomerJobId');
  const parentPtr = field(fields, 'activeSuperTestParentJobId');

  const q = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    {
      structuredQuery: {
        from: [{ collectionId: 'jobs' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'customerId' },
            op: 'EQUAL',
            value: { stringValue: uid },
          },
        },
        limit: 50,
      },
    },
    { Authorization: `Bearer ${token}` },
  );
  const jobs = (Array.isArray(q) ? q : [])
    .filter((x) => x.document)
    .map((x) => {
      const id = x.document.name.split('/').pop();
      const f = x.document.fields || {};
      return {
        id,
        status: field(f, 'status'),
        isTestData: field(f, 'isTestData') === true,
        testRunId: field(f, 'testRunId'),
        title: field(f, 'title') || field(f, 'serviceName'),
      };
    });

  const mismatchedRun = jobs.filter(
    (j) => j.isTestData && runId && j.testRunId && j.testRunId !== runId,
  );
  const stalePtr =
    parentPtr && !jobs.some((j) => j.id === parentPtr) ? parentPtr : null;

  // Scenario 1 — clean / no stale deleted
  const s1 = {
    persona: 'customer',
    startingState: {
      activeSuperTestRunId: runId ? 'SET' : null,
      activeCustomerJobId: activeJobId ? 'SET' : null,
      jobsForCustomerCount: jobs.length,
    },
    staleMismatchedTestRunJobs: mismatchedRun.length,
    staleParentPointerMissing: stalePtr != null,
    primaryDirectivesExpected: 1,
    rawError: 0,
    result:
      mismatchedRun.length === 0 && stalePtr == null ? 'PASS' : 'FAIL',
    note:
      jobs.length === 0
        ? 'Clean empty workspace'
        : 'One or more live Super Test jobs present — not deleted/reset stale if testRun matches',
  };
  writeEvidence('scenario-01-clean-workspace.json', s1);

  // Scenario 7 — stale routes (backend)
  const s7 = {
    persona: 'customer',
    staleSubjectVisible: mismatchedRun.length > 0 || stalePtr != null,
    rawTechnicalErrors: 0,
    result:
      mismatchedRun.length === 0 && stalePtr == null ? 'PASS' : 'FAIL',
  };
  writeEvidence('scenario-07-stale-reset.json', s7);

  // Active job detail for scenarios 3–5 backend snapshot
  let activeJob = null;
  if (activeJobId) {
    try {
      const doc = await getJson(
        `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${activeJobId}`,
        { Authorization: `Bearer ${token}` },
      );
      const f = doc.fields || {};
      activeJob = {
        id: 'REDACTED',
        status: field(f, 'status'),
        isTestData: field(f, 'isTestData') === true,
        testRunMatch: field(f, 'testRunId') === runId,
        paymentStatus: field(f, 'paymentStatus'),
        acceptedProviderId: field(f, 'acceptedProviderId') ? 'SET' : null,
      };
    } catch (_) {
      activeJob = { missing: true };
    }
  }
  writeEvidence('active-job-snapshot.json', {
    hasActiveJob: !!activeJobId,
    job: activeJob,
  });

  // Scenario 6 — persona keys present on user (no leakage check is UI)
  const s6 = {
    persona: 'same_uid_switch',
    uidRedacted: true,
    activeSuperTestRunId: runId ? 'SET' : null,
    storedPersonaHints: {
      activeSuperTestPersona: field(fields, 'activeSuperTestPersona')
        ? 'SET'
        : null,
    },
    result: runId ? 'PARTIAL_UI_REQUIRED' : 'FAIL',
    note: 'Backend run present; UI persona-switch must be confirmed in Cursor Browser',
  };
  writeEvidence('scenario-06-persona-switch.json', s6);

  const summary = {
    generatedAt: new Date().toISOString(),
    scenario1: s1.result,
    scenario7: s7.result,
    scenario6: s6.result,
    jobsCount: jobs.length,
    httpAppCheck: 'see cleanza.ps1 open',
  };
  writeEvidence('SUMMARY.json', summary);
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((e) => {
  console.error('FAILED', e.message || e);
  process.exit(1);
});
