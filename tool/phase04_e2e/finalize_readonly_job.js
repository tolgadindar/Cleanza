/**
 * Read-only Phase 04 finalize check for existing live job.
 * Does NOT call mutate callables (no advance/report/regen/select).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const JOB_ID = 'ynpj396Yiyu1DhtxTXzM';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || '';
const OUT = path.resolve(__dirname, '../../.tool-results/phase04-live');

function readApiKey() {
  const text = fs.readFileSync(
    path.join(__dirname, '../../lib/firebase_options.dart'),
    'utf8',
  );
  return text.match(/apiKey:\s*'([^']+)'/)[1];
}

function postJson(url, body) {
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
        },
      },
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
  if (f.arrayValue && Array.isArray(f.arrayValue.values)) {
    return f.arrayValue.values
      .map((v) => (v.stringValue != null ? v.stringValue : null))
      .filter(Boolean);
  }
  return null;
}

async function main() {
  if (!PASSWORD.trim()) throw new Error('CLEANZA_SUPERTEST_PASSWORD required');
  const apiKey = readApiKey();
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  const token = signIn.idToken;
  const job = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${JOB_ID}`,
    { Authorization: `Bearer ${token}` },
  );
  const f = job.fields || {};
  const childJobIds = field(f, 'childJobIds') || [];
  const status = field(f, 'status');
  const customerActionType = field(f, 'customerActionType');
  const customerExecutionModel = field(f, 'customerExecutionModel');
  const discoveryStatus = field(f, 'discoveryStatus');

  // Expected after Phase 04 live: decision done, children from regen (2).
  const expectedChildren = 2;
  const duplicateChildren = childJobIds.length > expectedChildren;
  const ev = {
    scenario: 'phase04_finalize_readonly_job',
    jobId: JOB_ID,
    status,
    discoveryStatus,
    customerActionType,
    customerExecutionModel,
    childJobIds,
    childCount: childJobIds.length,
    duplicateChildJobs: duplicateChildren,
    mutated: false,
    result:
      status === 'workplan_waiting_first_job_approval' &&
      customerExecutionModel === 'step_by_step' &&
      childJobIds.length === expectedChildren &&
      !duplicateChildren
        ? 'PASS'
        : status && childJobIds.length >= 1 && !duplicateChildren
          ? 'PASS_WITH_NOTES'
          : 'FAIL',
    notes: [
      'read_only_no_callables',
      'no_advance_report_regen_select',
      childJobIds.length === expectedChildren
        ? 'child_count_matches_live_regen'
        : 'child_count=' + childJobIds.length,
    ],
    writtenAt: new Date().toISOString(),
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(
    path.join(OUT, 'finalize-readonly-job.json'),
    JSON.stringify(ev, null, 2),
  );
  console.log(JSON.stringify(ev, null, 2));
  if (ev.result === 'FAIL') process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
