/**
 * Console cleanup regression: customer home, categories, one sandbox job (no media).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const {
  signIn,
  call,
  ensureLegalTemplates,
  acceptWorkspaceLegal,
} = require('../customer_request_system_audit/simple_test_legal');
const {
  ensureSandboxMarketLocation,
  resetCreateJobRateLimit,
} = require('../customer_wizard_e2e/sandbox_fixtures');

let chromium;
try {
  chromium = require('../../.tooling/playwright/node_modules/playwright').chromium;
} catch (_) {
  chromium = require('playwright').chromium;
}

const OUT = path.resolve(__dirname, '../../.tool-results/customer-live-runtime-cleanup');
const BASE = process.env.CLEANZA_BASE_URL || 'http://localhost:5000';
const PASSWORD = process.env.CLEANZA_TEST_PASSWORD || 'CleanzaTest123!';
const EMAIL = 'customer.test@cleanza.com.tr';
const MINIMAL_MEDIA = [
  {
    url: 'https://firebasestorage.googleapis.com/v0/b/cleanza-d4662.appspot.com/o/supertest%2Fwizard.jpg?alt=media',
    type: 'image',
    storagePath: 'supertest/wizard.jpg',
    fileName: 'wizard.jpg',
    contentType: 'image/jpeg',
    sizeBytes: 2048,
  },
];

function field(f, k) {
  const v = f && f[k];
  if (!v) return null;
  if (v.stringValue != null) return v.stringValue;
  if (v.booleanValue != null) return v.booleanValue;
  return null;
}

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
          try {
            resolve(JSON.parse(raw));
          } catch (_) {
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

async function readUser(session) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  return {
    testRunId: field(doc.fields, 'testRunId'),
    activeCustomerJobId: field(doc.fields, 'activeCustomerJobId'),
    hasActiveCustomerFlow: field(doc.fields, 'hasActiveCustomerFlow'),
  };
}

async function readJob(session, jobId) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = doc.fields || {};
  return {
    status: field(f, 'status'),
    categoryId: field(f, 'categoryId'),
    serviceName: field(f, 'serviceName'),
  };
}

async function captureBrowserConsole() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const consoleErrors = [];
  const mimeFailures = [];

  page.on('console', (msg) => {
    const text = msg.text();
    if (
      msg.type() === 'error' ||
      /permission-denied|unsupported MIME|recaptchaKey undefined|initializeRecaptchaConfig failed|set cleanza_app_check_debug_token|CrmStaff/i.test(
        text,
      )
    ) {
      consoleErrors.push({ type: msg.type(), text });
    }
  });

  page.on('response', async (response) => {
    const url = response.url();
    const contentType = response.headers()['content-type'] || '';
    if (
      /\.js(\?|$)/i.test(url) &&
      contentType.includes('text/html') &&
      response.status() >= 200 &&
      response.status() < 400
    ) {
      mimeFailures.push({ url, contentType, status: response.status() });
    }
  });

  await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(8000);
  await browser.close();
  return { consoleErrors, mimeFailures };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });

  const browserCapture = await captureBrowserConsole();

  const session = await signIn(EMAIL, PASSWORD);
  let testRunId = 'manual_flow_role_testing';
  try {
    const userDoc = await getJson(
      `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/users/${session.uid}`,
      { Authorization: `Bearer ${session.token}` },
    );
    testRunId = field(userDoc.fields, 'testRunId') || testRunId;
  } catch (_) {}

  await call(session, 'resetSandboxCustomerJobTestState', {
    targetUid: session.uid,
    testRunId,
    dryRun: false,
  });
  await resetCreateJobRateLimit(session.uid);
  await ensureSandboxMarketLocation(testRunId);
  await ensureLegalTemplates(session);
  await acceptWorkspaceLegal(session, 'customer');

  const categories = await postJson(
    'https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents:runQuery',
    {
      structuredQuery: {
        from: [{ collectionId: 'serviceTypes' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'active' },
            op: 'EQUAL',
            value: { booleanValue: true },
          },
        },
      },
    },
    { Authorization: `Bearer ${session.token}` },
  );

  let categoryCount = 0;
  if (Array.isArray(categories)) {
    categoryCount = categories.filter((row) => row.document?.name?.includes('/serviceTypes/')).length;
  }

  const avail = await call(session, 'checkCustomerServiceAvailability', {
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    categoryId: 'kapi_pencere',
    categoryName: 'Kapı / Pencere',
    serviceId: 'sineklik',
    serviceName: 'Sineklik',
    requiresDiscovery: false,
  });

  const payload = {
    categoryId: 'kapi_pencere',
    categoryName: 'Kapı / Pencere',
    serviceId: 'sineklik',
    serviceName: 'Sineklik',
    serviceType: 'Sineklik',
    title: 'Console cleanup regression — sineklik',
    description:
      'Konsol temizligi regresyonu — medya olmadan kucuk sandbox talebi otuz karakter.',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    fullAddress: 'Atatürk Cad. No:12, Alsancak, Konak, İzmir',
    phoneVerified: true,
    preferredDateType: 'asap',
    preferredTimeRange: 'morning',
    urgency: 'planli',
    answers: { issue_type: ['screen_door'], urgency: 'planli', serviceType: 'Sineklik' },
    media: MINIMAL_MEDIA,
    isTestData: true,
    testRunId,
  };

  let created = null;
  let createError = null;
  try {
    created = await call(session, 'createCustomerJobRequest', payload);
  } catch (e) {
    createError = String(e.message || e);
  }

  const jobId = created?.jobId || null;
  let job = null;
  let userAfter = null;
  if (jobId) {
    job = await readJob(session, jobId);
    userAfter = await readUser(session);
  }

  const consoleAppCheck = browserCapture.consoleErrors.filter((e) =>
    /recaptchaKey undefined|initializeRecaptchaConfig failed|set cleanza_app_check_debug_token/i.test(
      e.text,
    ),
  );
  const consoleCategory = browserCapture.consoleErrors.filter((e) =>
    /Kategori|permission-denied|serviceTypes/i.test(e.text),
  );
  const consoleMime = browserCapture.consoleErrors.filter((e) => /MIME|text\/html/i.test(e.text));
  const consoleCrm = browserCapture.consoleErrors.filter((e) => /CrmStaff/i.test(e.text));

  const result = {
    at: new Date().toISOString(),
    browserCapture,
    categoryCount,
    availability: avail,
    createError,
    created,
    job,
    userAfter,
    jobId,
    customerVisible:
      userAfter?.hasActiveCustomerFlow === true && userAfter?.activeCustomerJobId === jobId,
    consoleAppCheckErrors: consoleAppCheck,
    consoleCategoryPermissionErrors: consoleCategory,
    consoleMimeErrors: consoleMime.length + browserCapture.mimeFailures.length,
    mimeFailures: browserCapture.mimeFailures,
    consoleCrmErrors: consoleCrm,
    pass:
      avail.available === true &&
      !createError &&
      !!jobId &&
      userAfter?.activeCustomerJobId === jobId &&
      consoleAppCheck.length === 0 &&
      consoleCategory.length === 0 &&
      consoleMime.length === 0 &&
      browserCapture.mimeFailures.length === 0 &&
      consoleCrm.length === 0,
  };

  fs.writeFileSync(path.join(OUT, 'console-cleanup-regression.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.pass ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
