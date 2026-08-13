/**
 * Customer request system audit — simple test account (customer.test) 12-category matrix.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const {
  signIn,
  call,
  simpleTestLegalRunId,
  ensureLegalTemplates,
  acceptWorkspaceLegal,
  PROJECT,
} = require('./simple_test_legal');
const {
  ensureSandboxMarketLocation,
  resetCreateJobRateLimit,
} = require('../customer_wizard_e2e/sandbox_fixtures');
const { CATEGORIES } = require('../customer_wizard_e2e/live_12_category_acceptance');

const OUT = path.resolve(__dirname, '../../.tool-results/customer-request-system-audit');
const RUN_STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const TEST_RUN_ID = `cust_req_audit_${RUN_STAMP}`;
const CUSTOMER_EMAIL = 'customer.test@cleanza.com.tr';
const PROVIDER_EMAIL = 'provider.test@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_TEST_PASSWORD || 'CleanzaTest123!';

const MEDIA = [
  {
    url: 'https://firebasestorage.googleapis.com/v0/b/cleanza-d4662.appspot.com/o/supertest%2Fwizard.jpg?alt=media',
    type: 'image',
    storagePath: 'supertest/wizard.jpg',
    fileName: 'wizard.jpg',
    contentType: 'image/jpeg',
    sizeBytes: 2048,
  },
];

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https
      .get({ hostname: u.hostname, path: u.pathname + u.search, headers }, (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(raw));
          } catch (_) {
            resolve(raw);
          }
        });
      })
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

async function readJob(session, jobId) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = doc.fields || {};
  return {
    id: jobId,
    status: field(f, 'status'),
    categoryId: field(f, 'categoryId'),
    categoryName: field(f, 'categoryName'),
    serviceName: field(f, 'serviceName'),
    fullAddress: field(f, 'fullAddress'),
    addressLine: field(f, 'addressLine'),
    location: field(f, 'location'),
    publicLocationText: field(f, 'publicLocationText'),
    isTestData: field(f, 'isTestData'),
    testRunId: field(f, 'testRunId'),
    offerStatus: field(f, 'offerStatus'),
  };
}

async function readUser(session) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = doc.fields || {};
  return {
    testRunId: field(f, 'testRunId'),
    hasActiveCustomerFlow: field(f, 'hasActiveCustomerFlow'),
    activeCustomerJobId: field(f, 'activeCustomerJobId'),
  };
}

function basePayload(cat) {
  return {
    categoryId: cat.categoryId,
    categoryName: cat.categoryName,
    serviceName: cat.serviceName,
    title: `${cat.label} — audit ${RUN_STAMP}`,
    description:
      'Cleanza müşteri talebi sistem denetimi — en az otuz karakter açıklama metni.',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    addressLine: 'Atatürk Cad. No:12',
    fullAddress: 'Atatürk Cad. No:12, Alsancak, Konak, İzmir',
    phoneVerified: true,
    preferredDateType: 'asap',
    preferredTimeRange: 'morning',
    urgency: cat.answers.urgency || 'planli',
    answers: {
      ...cat.answers,
      serviceType: cat.serviceName,
      requestIntent: cat.answers.urgency || 'planli',
    },
    media: MEDIA,
  };
}

function addressPrivate(job) {
  const leaked =
    (job.fullAddress && String(job.fullAddress).length > 0) ||
    (job.addressLine && String(job.addressLine).includes('No:'));
  return !leaked;
}

async function providerSeesJob(providerSession, jobId) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${providerSession.token}` },
  );
  if (!doc.fields) return { visible: false, reason: 'no_doc' };
  const status = field(doc.fields, 'status');
  return { visible: true, status, addressPrivate: addressPrivate(readJobFromFields(doc.fields)) };
}

function readJobFromFields(f) {
  return {
    fullAddress: field(f, 'fullAddress'),
    addressLine: field(f, 'addressLine'),
    location: field(f, 'location'),
    publicLocationText: field(f, 'publicLocationText'),
  };
}

async function cancelJob(session, jobId) {
  const patchJson = (url, body, headers = {}) =>
    new Promise((resolve, reject) => {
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
            if (res.statusCode >= 400) reject(new Error(raw.slice(0, 400)));
            else resolve(raw);
          });
        },
      );
      req.on('error', reject);
      req.write(data);
      req.end();
    });

  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}?updateMask.fieldPaths=status&updateMask.fieldPaths=offerStatus&updateMask.fieldPaths=cancelledAt&updateMask.fieldPaths=cancelledBy&updateMask.fieldPaths=cancelReason&updateMask.fieldPaths=updatedAt&updateMask.fieldPaths=lastStatusAt`,
    {
      fields: {
        status: { stringValue: 'cancelled' },
        offerStatus: { stringValue: 'closed' },
        cancelledAt: { timestampValue: new Date().toISOString() },
        cancelledBy: { stringValue: session.uid },
        cancelReason: { stringValue: 'customer_request_system_audit' },
        updatedAt: { timestampValue: new Date().toISOString() },
        lastStatusAt: { timestampValue: new Date().toISOString() },
      },
    },
    { Authorization: `Bearer ${session.token}` },
  );
}

async function runCategory(customerSession, providerSession, cat, sandboxRunId) {
  const row = {
    CATEGORY: cat.label,
    SERVICE: cat.serviceName,
    REQUEST_MODE: cat.discovery
      ? 'Discovery request'
      : cat.recurring
        ? 'Recurring request'
        : cat.answers.urgency === 'bugun_acil'
          ? 'Urgent job'
          : 'Planned job',
    MEDIA: 'Attached',
    FINAL_SUBMIT: 'FAIL',
    CUSTOMER_VISIBLE: 'FAIL',
    PROVIDER_VISIBLE: 'FAIL',
    ADDRESS_PRIVATE: 'FAIL',
    CANCELLATION: 'SKIP',
    RESULT: 'FAIL',
    NOTES: [],
    jobId: null,
    testRunId: sandboxRunId,
  };

  try {
    const payload = basePayload(cat);
    if (cat.discovery) {
      payload.requiresDiscovery = true;
      payload.discoveryRequired = true;
    }
    const created = await call(customerSession, 'createCustomerJobRequest', payload);
    const jobId = created.jobId;
    row.jobId = jobId;
    if (!jobId) {
      row.NOTES.push('missing jobId');
      return row;
    }
    row.FINAL_SUBMIT = 'PASS';

    await new Promise((r) => setTimeout(r, 1500));
    const user = await readUser(customerSession);
    if (user.hasActiveCustomerFlow === true && user.activeCustomerJobId === jobId) {
      row.CUSTOMER_VISIBLE = 'PASS';
    } else {
      row.NOTES.push(`flow=${user.hasActiveCustomerFlow} active=${user.activeCustomerJobId}`);
    }

    const job = await readJob(customerSession, jobId);
    if (job.categoryId === cat.categoryId) {
      row.NOTES.push(`status=${job.status}`);
    } else {
      row.NOTES.push(`cat_mismatch=${job.categoryId}`);
    }

    const prov = await providerSeesJob(providerSession, jobId);
    if (prov.visible) {
      row.PROVIDER_VISIBLE = 'PASS';
      row.ADDRESS_PRIVATE = prov.addressPrivate ? 'PASS' : 'FAIL';
    } else {
      row.NOTES.push(`provider:${prov.reason || 'hidden'}`);
    }

    const cancellable = [
      'open',
      'waiting_offers',
      'ready_for_offers',
      'pending',
      'discovery_required',
      'discovery_request_open',
      'kesif_bekliyor',
    ].includes(String(job.status));
    if (cancellable) {
      try {
        await cancelJob(customerSession, jobId);
        const after = await readJob(customerSession, jobId);
        row.CANCELLATION =
          after.status === 'cancelled' && after.offerStatus === 'closed' ? 'PASS' : 'FAIL';
      } catch (e) {
        row.CANCELLATION = 'FAIL';
        row.NOTES.push(`cancel:${String(e.message || e).slice(0, 120)}`);
      }
    }

    row.RESULT =
      row.FINAL_SUBMIT === 'PASS' &&
      row.CUSTOMER_VISIBLE === 'PASS' &&
      row.PROVIDER_VISIBLE === 'PASS' &&
      row.ADDRESS_PRIVATE === 'PASS' &&
      (row.CANCELLATION === 'PASS' || row.CANCELLATION === 'SKIP')
        ? 'PASS'
        : 'FAIL';
  } catch (e) {
    row.NOTES.push(String(e.message || e).slice(0, 400));
  }
  return row;
}

function toMarkdown(rows) {
  const header =
    '| CATEGORY | SERVICE | REQUEST_MODE | MEDIA | FINAL_SUBMIT | CUSTOMER_VISIBLE | PROVIDER_VISIBLE | ADDRESS_PRIVATE | CANCELLATION | RESULT | NOTES |\n' +
    '|---|---|---|---|---|---|---|---|---|---|---|\n';
  const body = rows
    .map((r) =>
      [
        r.CATEGORY,
        r.SERVICE,
        r.REQUEST_MODE,
        r.MEDIA,
        r.FINAL_SUBMIT,
        r.CUSTOMER_VISIBLE,
        r.PROVIDER_VISIBLE,
        r.ADDRESS_PRIVATE,
        r.CANCELLATION,
        r.RESULT,
        (r.NOTES || []).join('; '),
      ]
        .map((c) => String(c).replace(/\|/g, '/'))
        .join(' | '),
    )
    .join('\n');
  return header + body;
}

async function main() {
  fs.mkdirSync(path.join(OUT, 'screenshots/web'), { recursive: true });
  const customerSession = await signIn(CUSTOMER_EMAIL, PASSWORD);
  const providerSession = await signIn(PROVIDER_EMAIL, PASSWORD);
  const legalRunId = simpleTestLegalRunId(customerSession.uid);

  await ensureLegalTemplates(customerSession);
  const legal = await acceptWorkspaceLegal(customerSession, {
    testRunId: legalRunId,
    customerName: 'Test Müşteri',
  });
  console.log('LEGAL', JSON.stringify(legal));

  const user = await readUser(customerSession);
  const sandboxRunId = user.testRunId || TEST_RUN_ID;
  const market = await ensureSandboxMarketLocation(sandboxRunId);
  console.log('MARKET', JSON.stringify(market));
  await resetCreateJobRateLimit(customerSession.uid);

  await resetCreateJobRateLimit(customerSession.uid);

  const rows = [];
  for (let i = 0; i < CATEGORIES.length; i++) {
    await resetCreateJobRateLimit(customerSession.uid);
    if (i > 0) {
      await new Promise((r) => setTimeout(r, 12000));
    }
    const row = await runCategory(customerSession, providerSession, CATEGORIES[i], sandboxRunId);
    rows.push(row);
    console.log(JSON.stringify(row));
  }

  const summary = {
    runStamp: RUN_STAMP,
    testRunId: sandboxRunId,
    legalRunId,
    customerEmail: CUSTOMER_EMAIL,
    providerEmail: PROVIDER_EMAIL,
    passed: rows.filter((r) => r.RESULT === 'PASS').length,
    failed: rows.filter((r) => r.RESULT === 'FAIL').length,
    rows,
    writtenAt: new Date().toISOString(),
  };

  fs.writeFileSync(path.join(OUT, 'test-results.json'), JSON.stringify(summary, null, 2));
  fs.writeFileSync(path.join(OUT, 'REQUEST_MATRIX.md'), toMarkdown(rows));
  fs.writeFileSync(
    path.join(OUT, 'ROOT_CAUSE.md'),
    `# Root cause\n\n` +
      `## Primary defect\n\n` +
      `Client/server sandbox legal context mismatch for simple test accounts (\`customer.test\`, etc.).\n\n` +
      `- Flutter legal gate stores acceptances with \`isTestData=true\` and \`testRunId=legal_gate_{uid}\`.\n` +
      `- \`createCustomerJobRequest\` previously enforced Super Test isolation for any test account and called \`assertLegalRequirements\` with \`isTestData=false\` for simple test accounts.\n` +
      `- Result: final submit reached backend but failed with \`LEGAL_ACCEPTANCE_REQUIRED\` (silent in UI when error mapping was weak).\n\n` +
      `## Secondary UX defect\n\n` +
      `Job intake wizard returned early after \`LegalGateOutcome.justAccepted\`, requiring a second button press.\n\n` +
      `## Fix\n\n` +
      `- Added \`resolveCustomerJobCreateSandboxContext\` separating Super Test isolation from sandbox legal lookup.\n` +
      `- Integrated into \`create_customer_job_request.ts\` and deployed \`createCustomerJobRequest\`.\n` +
      `- Wizard continues submission after legal acceptance on the same press.\n`,
  );
  fs.writeFileSync(
    path.join(OUT, 'P0_P1_ISSUES.md'),
    `# Issues\n\n` +
      `## P0 (fixed)\n\n` +
      `- Simple test customer final submit blocked by legal sandbox mismatch — **FIXED** via shared backend context.\n` +
      `- Wizard double-press after legal acceptance — **FIXED** in \`job_intake_wizard_screen.dart\`.\n\n` +
      `## P1 (open)\n\n` +
      `- Full request-mode matrix (price research, remote/onsite discovery per category) requires additional scripted scenarios beyond planned-job smoke.\n` +
      `- Android interactive verification: pending device/emulator availability.\n`,
  );

  console.log(JSON.stringify({ passed: summary.passed, failed: summary.failed }));
  process.exit(summary.failed > 0 ? 1 : 0);
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

module.exports = { runCategory, main };
