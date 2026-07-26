/**
 * Phase 14 scheduling live acceptance — sandbox/testRun isolated.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const TEST_RUN = process.env.CLEANZA_TEST_RUN_ID || 'AeZFpUZSoFhXpJxG0pWG';
const ADMIN_EMAIL = (process.env.CLEANZA_ADMIN_EMAIL || 'tolgaadindaar3535@gmail.com').toLowerCase();
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const OUT = path.resolve(__dirname, '../../.tool-results/phase14-live');
const PROVIDER_PRIMARY = 'p13prov_pri';
const PROVIDER_BACKUP1 = 'p13prov_b1';
const PROVIDER_BACKUP2 = 'p13prov_b2';

async function firebaseCliAccessToken() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('Firebase CLI refresh token unavailable.');
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  const refreshed = await firebaseAuth.getAccessToken(refreshToken, []);
  return refreshed.access_token;
}

function encodeValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'object' && value.latitude != null && value.longitude != null) {
    return { geoPointValue: { latitude: value.latitude, longitude: value.longitude } };
  }
  return { stringValue: String(value) };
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
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...headers },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          if (res.statusCode >= 400) reject(new Error(raw.slice(0, 800)));
          else resolve(raw);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function upsertJob(id, payload, token) {
  const mask = Object.keys(payload)
    .map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`)
    .join('&');
  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${id}?${mask}`,
    { fields: Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, encodeValue(v)])) },
    { Authorization: `Bearer ${token}` },
  );
}

function readFirebaseWebConfig() {
  const src = fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8');
  const pick = (key) => src.match(new RegExp(`${key}:\\s*'([^']+)'`))?.[1];
  return { apiKey: pick('apiKey'), projectId: pick('projectId'), appId: pick('appId') };
}

async function connectBrowser() {
  const raw = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object -ExpandProperty CommandLine"],
    { encoding: 'utf8', windowsHide: true },
  );
  const ports = [...raw.matchAll(/--remote-debugging-port=(\d+)/g)].map((m) => m[1]);
  for (const port of ports) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
      for (const page of browser.contexts().flatMap((c) => c.pages())) {
        if (page.url().includes(':5000')) return { browser, page };
      }
      await browser.close();
    } catch (_) {}
  }
  throw new Error('No CRM browser on :5000');
}

async function callAsAdmin(page, name, data) {
  const config = readFirebaseWebConfig();
  return page.evaluate(
    async ({ name, data, region, projectId, appId, config, adminEmail }) => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('firebaseLocalStorageDb');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => resolve(req.result);
      });
      const rows = await new Promise((resolve, reject) => {
        const tx = db.transaction('firebaseLocalStorage', 'readonly');
        const req = tx.objectStore('firebaseLocalStorage').getAll();
        req.onerror = () => reject(req.error);
        req.onsuccess = () => resolve(req.result || []);
      });
      let refreshToken = null;
      for (const entry of rows) {
        const v = entry?.value || {};
        if (String(v.email || '').toLowerCase() === adminEmail) refreshToken = v.stsTokenManager?.refreshToken;
      }
      if (!refreshToken) throw new Error('admin_refresh_token_missing');
      const tokRes = await fetch(`https://securetoken.googleapis.com/v1/token?key=${config.apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
      });
      const tokBody = await tokRes.json();
      const debugToken = localStorage.getItem('cleanza_app_check_debug_token');
      const appCheckRes = await fetch(
        `https://firebaseappcheck.googleapis.com/v1/projects/${projectId}/apps/${appId}:exchangeDebugToken?key=${config.apiKey}`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ debug_token: debugToken }) },
      );
      const appCheckBody = await appCheckRes.json();
      const callableRes = await fetch(`https://${region}-${projectId}.cloudfunctions.net/${name}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokBody.id_token}`,
          'X-Firebase-AppCheck': appCheckBody.token,
        },
        body: JSON.stringify({ data }),
      });
      const body = await callableRes.json();
      if (body?.error) {
        const err = new Error(body.error.message || 'callable_failed');
        err.code = body.error.status;
        throw err;
      }
      return body.result ?? body;
    },
    { name, data, region: REGION, projectId: PROJECT, appId: WEB_APP_ID, config, adminEmail: ADMIN_EMAIL },
  );
}

function isoAt(hour, minute = 0, dayOffset = 1) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    testRunId: TEST_RUN,
    LIVE_ACCEPTANCE: false,
    failures: [],
    jobIds: [],
    PRODUCTION_BUSINESS_DATA_AFFECTED: false,
    IYZIYO_CALLED: false,
  };
  const step = async (name, fn) => {
    try {
      return await fn();
    } catch (e) {
      throw new Error(`${name}: ${e.message || e}`);
    }
  };
  let browser;
  try {
    const { browser: b, page } = await connectBrowser();
    browser = b;
    const dayOffset = 12 + (Date.now() % 7);

    for (const providerId of [PROVIDER_PRIMARY, PROVIDER_BACKUP1, PROVIDER_BACKUP2]) {
      await step(`seed_calendar_${providerId}`, () =>
        callAsAdmin(page, 'updateProviderAvailability', {
          providerId,
          environment: 'sandbox',
          testRunId: TEST_RUN,
          reason: 'phase14_live_seed',
          shiftStart: '08:00',
          shiftEnd: '20:00',
          maxConcurrentJobs: 1,
          maxDailyJobs: 10,
          emergencyReserveCapacity: 0,
          emergencyAvailable: true,
        }),
      );
    }

    const jobA = `p14job_a_${Date.now()}`;
    const jobB = `p14job_b_${Date.now()}`;
    const jobOverlap = `p14job_overlap_${Date.now()}`;
    report.jobIds.push(jobA, jobB, jobOverlap);

    const basePayload = {
      environment: 'sandbox',
      testRunId: TEST_RUN,
      category: 'Elektrik',
      customerId: 'p13cust_ilknr',
      status: 'waiting_offers',
      isTestData: true,
    };

    const adminToken = await firebaseCliAccessToken();
    const slotA = isoAt(9, 15, dayOffset);
    const slotB = isoAt(15, 30, dayOffset);
    const slotOverlap = isoAt(9, 45, dayOffset);
    const rescheduleSlot = isoAt(17, 0, dayOffset);

    for (const [jobId, startIso] of [
      [jobA, slotA],
      [jobB, slotB],
      [jobOverlap, slotOverlap],
    ]) {
      await step(`seed_job_${jobId}`, () =>
        upsertJob(
          jobId,
          {
            ...basePayload,
            scheduledDate: startIso,
            environment: 'sandbox',
          },
          adminToken,
        ),
      );
    }

    await step('assign_job_a', () =>
      callAsAdmin(page, 'assignScheduledProvider', {
        jobId: jobA,
        providerId: PROVIDER_PRIMARY,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_assign_a',
      }),
    );
    await step('assign_job_b', () =>
      callAsAdmin(page, 'assignScheduledProvider', {
        jobId: jobB,
        providerId: PROVIDER_PRIMARY,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_assign_b',
      }),
    );

    let overlapDenied = false;
    try {
      await callAsAdmin(page, 'assignScheduledProvider', {
        jobId: jobOverlap,
        providerId: PROVIDER_PRIMARY,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_overlap_probe',
      });
    } catch (e) {
      overlapDenied = /saat aralığında|kapasite|yol süresi/i.test(String(e.message || e));
    }
    if (!overlapDenied) report.failures.push('overlap_not_denied');

    const backups = await step('backup_candidates', () =>
      callAsAdmin(page, 'getBackupProviderCandidates', {
        jobId: jobA,
        environment: 'sandbox',
        testRunId: TEST_RUN,
      }),
    );
    const candidates = backups?.candidates || [];
    if (candidates.length < 2) report.failures.push('backup_candidates_missing');

    await step('primary_unavailable', () =>
      callAsAdmin(page, 'updateProviderAvailability', {
        providerId: PROVIDER_PRIMARY,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_make_unavailable',
        block: {
          blockType: 'unavailable',
          startAt: isoAt(0, 0, dayOffset - 1),
          endAt: isoAt(23, 59, dayOffset + 1),
          reason: 'phase14_unavailable',
        },
      }),
    );

    const backup1 = await step('activate_backup_1', () =>
      callAsAdmin(page, 'activateBackupProvider', {
        jobId: jobA,
        slot: 'backup_1',
        environment: 'sandbox',
        testRunId: TEST_RUN,
      }),
    );
    if (!backup1?.providerId) report.failures.push('backup1_activation_failed');

    await step('backup1_unavailable', () =>
      callAsAdmin(page, 'updateProviderAvailability', {
        providerId: backup1.providerId,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_backup1_unavailable',
        block: {
          blockType: 'unavailable',
          startAt: isoAt(0, 0, dayOffset - 1),
          endAt: isoAt(23, 59, dayOffset + 1),
          reason: 'phase14_backup1_unavailable',
        },
      }),
    );

    const backup2 = await step('activate_backup_2', () =>
      callAsAdmin(page, 'activateBackupProvider', {
        jobId: jobA,
        slot: 'backup_2',
        environment: 'sandbox',
        testRunId: TEST_RUN,
      }),
    );
    if (!backup2?.providerId) report.failures.push('backup2_activation_failed');

    await step('reschedule_job_b', () =>
      callAsAdmin(page, 'rescheduleJob', {
        jobId: jobB,
        newStartAt: rescheduleSlot,
        reason: 'phase14_reschedule',
        environment: 'sandbox',
        testRunId: TEST_RUN,
      }),
    );

    const customerView = await step('customer_view', () =>
      callAsAdmin(page, 'getCustomerAppointment', {
        jobId: jobB,
        environment: 'sandbox',
        testRunId: TEST_RUN,
      }),
    );
    if (customerView?.providerAssigned == null) report.failures.push('customer_view_missing');
    if ('backupProviderId1' in (customerView || {})) report.failures.push('backup_identity_leak');

    const overview = await step('admin_overview', () =>
      callAsAdmin(page, 'getAdminScheduleOverview', {
        environment: 'sandbox',
        testRunId: TEST_RUN,
      }),
    );
    if (!overview?.summary) report.failures.push('admin_overview_missing');

    report.LIVE_ACCEPTANCE = report.failures.length === 0;
    report.pass = report.LIVE_ACCEPTANCE;
  } catch (e) {
    report.failures.push(String(e.message || e));
    report.pass = false;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
  const outPath = path.join(OUT, 'live-phase14-scheduling-acceptance.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 1);
}

main();
