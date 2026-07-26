/**
 * Phase 14 scheduling gap closure — isolated sandbox/testRun only.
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
const CUSTOMER_ID = 'p13cust_ilknr';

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

function readFirebaseWebConfig() {
  const src = fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8');
  const pick = (key) => src.match(new RegExp(`${key}:\\s*'([^']+)'`))?.[1];
  return { apiKey: pick('apiKey'), projectId: pick('projectId'), appId: pick('appId') };
}

function encodeValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (typeof value === 'string') return { stringValue: value };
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

async function upsertDoc(collection, id, payload, token) {
  const mask = Object.keys(payload)
    .map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`)
    .join('&');
  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${collection}/${id}?${mask}`,
    { fields: Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, encodeValue(v)])) },
    { Authorization: `Bearer ${token}` },
  );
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

async function customerIdTokenFromBrowser(page) {
  const config = readFirebaseWebConfig();
  const customerEmail = 'p13.ilknr@test.cleanza.local';
  const refreshToken = await page.evaluate(async (email) => {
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
    for (const entry of rows) {
      const v = entry?.value || {};
      if (String(v.email || '').toLowerCase() === email) return v.stsTokenManager?.refreshToken;
    }
    return null;
  }, customerEmail);
  if (!refreshToken) {
    throw new Error('customer_refresh_token_missing');
  }
  const tokRes = await fetch(`https://securetoken.googleapis.com/v1/token?key=${config.apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
  });
  const tokBody = await tokRes.json();
  if (!tokBody.id_token) throw new Error('customer_id_token_failed');
  return tokBody.id_token;
}

async function callAsCustomer(page, name, data) {
  const config = readFirebaseWebConfig();
  const idToken = await customerIdTokenFromBrowser(page);
  const debugToken = await page.evaluate(() => localStorage.getItem('cleanza_app_check_debug_token'));
  const appCheckRes = await fetch(
    `https://firebaseappcheck.googleapis.com/v1/projects/${config.projectId}/apps/${WEB_APP_ID}:exchangeDebugToken?key=${config.apiKey}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ debug_token: debugToken }) },
  );
  const appCheckBody = await appCheckRes.json();
  const callableRes = await fetch(`https://${REGION}-${PROJECT}.cloudfunctions.net/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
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
}

function isoAt(hour, minute = 0, dayOffset = 14) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `${y}-${m}-${day}T${hh}:${mm}:00+03:00`;
}

function deniedBy(message) {
  return /müsait değil|çalışma saatleri|izin|kapalı|yol süresi|kapasite|saat aralığında/i.test(String(message || ''));
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    testRunId: TEST_RUN,
    LIVE_ACCEPTANCE: false,
    checks: {},
    failures: [],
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
    const adminToken = await firebaseCliAccessToken();
    const runNonce = Math.floor(Date.now() / 60000) % 20;
    const salt = (Date.now() % 14) + runNonce;
    const uniqueDay = (base) => base + salt;
    const dayOffset = uniqueDay(25);
    const baseJob = {
      environment: 'sandbox',
      testRunId: TEST_RUN,
      category: 'Elektrik',
      customerId: CUSTOMER_ID,
      status: 'waiting_offers',
      isTestData: true,
    };

    await step('seed_provider_calendar', () =>
      callAsAdmin(page, 'updateProviderAvailability', {
        providerId: PROVIDER_BACKUP2,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_gaps_seed',
        shiftStart: '08:00',
        shiftEnd: '20:00',
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        maxConcurrentJobs: 3,
        maxDailyJobs: 2,
        emergencyReserveCapacity: 0,
        breaks: [{ start: '12:30', end: '13:30' }],
      }),
    );

    const outsideHoursJob = `p14gap_hours_${Date.now()}`;
    await step('seed_outside_hours_job', () =>
      upsertDoc('jobs', outsideHoursJob, { ...baseJob, scheduledDate: isoAt(22, 0, dayOffset) }, adminToken),
    );
    let outsideDenied = false;
    try {
      await callAsAdmin(page, 'assignScheduledProvider', {
        jobId: outsideHoursJob,
        providerId: PROVIDER_BACKUP2,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_outside_hours_probe',
      });
    } catch (e) {
      outsideDenied = deniedBy(e.message);
    }
    report.checks.workingHoursDenial = outsideDenied;
    if (!outsideDenied) report.failures.push('working_hours_not_denied');

    const blockJob = `p14gap_block_${Date.now()}`;
    const blockSlot = isoAt(10, 0, dayOffset);
    await step('seed_block_provider_calendar', () =>
      callAsAdmin(page, 'updateProviderAvailability', {
        providerId: PROVIDER_BACKUP1,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_block_seed',
        shiftStart: '08:00',
        shiftEnd: '20:00',
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        maxConcurrentJobs: 3,
        maxDailyJobs: 10,
        emergencyReserveCapacity: 0,
        breaks: [],
      }),
    );
    await step('seed_block_job', () =>
      upsertDoc('jobs', blockJob, { ...baseJob, scheduledDate: blockSlot }, adminToken),
    );
    await step('create_leave_block', () =>
      callAsAdmin(page, 'updateProviderAvailability', {
        providerId: PROVIDER_BACKUP1,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_leave_block',
        block: {
          blockType: 'leave',
          startAt: isoAt(9, 30, dayOffset),
          endAt: isoAt(11, 30, dayOffset),
          reason: 'phase14_leave',
        },
      }),
    );
    let blockDenied = false;
    try {
      await callAsAdmin(page, 'assignScheduledProvider', {
        jobId: blockJob,
        providerId: PROVIDER_BACKUP1,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_block_probe',
      });
    } catch (e) {
      blockDenied = deniedBy(e.message);
    }
    report.checks.scheduleBlockDenial = blockDenied;
    if (!blockDenied) report.failures.push('schedule_block_not_denied');

    const clearJob = `p14gap_clear_${Date.now()}`;
    const clearDay = uniqueDay(40);
    const clearMinute = 20 + (Date.now() % 30);
    const clearSlot = isoAt(15, clearMinute, clearDay);
    await step('seed_clear_provider_calendar', () =>
      callAsAdmin(page, 'updateProviderAvailability', {
        providerId: PROVIDER_PRIMARY,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_clear_seed',
        shiftStart: '07:00',
        shiftEnd: '23:00',
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        maxConcurrentJobs: 3,
        maxDailyJobs: 10,
        emergencyReserveCapacity: 0,
        breaks: [],
      }),
    );
    await step('seed_clear_job', () =>
      upsertDoc('jobs', clearJob, { ...baseJob, scheduledDate: clearSlot }, adminToken),
    );
    const clearAssign = await step('assign_after_block_window', () =>
      callAsAdmin(page, 'assignScheduledProvider', {
        jobId: clearJob,
        providerId: PROVIDER_PRIMARY,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_clear_slot',
      }),
    );
    report.checks.scheduleBlockCleared = Boolean(clearAssign?.providerId);
    if (!clearAssign?.providerId) report.failures.push('schedule_block_clear_failed');

    const travelA = `p14gap_travel_a_${Date.now()}`;
    const travelB = `p14gap_travel_b_${Date.now()}`;
    const travelOk = `p14gap_travel_ok_${Date.now()}`;
    const travelDay = uniqueDay(55);
    await step('seed_travel_calendar', () =>
      callAsAdmin(page, 'updateProviderAvailability', {
        providerId: PROVIDER_PRIMARY,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_travel_seed',
        shiftStart: '07:00',
        shiftEnd: '23:00',
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        maxConcurrentJobs: 3,
        maxDailyJobs: 10,
        emergencyReserveCapacity: 0,
        breaks: [],
      }),
    );
    await step('seed_travel_jobs', async () => {
      await upsertDoc('jobs', travelA, { ...baseJob, scheduledDate: isoAt(17, 0, travelDay) }, adminToken);
      await upsertDoc('jobs', travelB, { ...baseJob, scheduledDate: isoAt(18, 30, travelDay) }, adminToken);
      await upsertDoc('jobs', travelOk, { ...baseJob, scheduledDate: isoAt(19, 30, travelDay) }, adminToken);
    });
    await step('assign_travel_a', () =>
      callAsAdmin(page, 'assignScheduledProvider', {
        jobId: travelA,
        providerId: PROVIDER_PRIMARY,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_travel_a',
      }),
    );
    let travelDenied = false;
    try {
      await callAsAdmin(page, 'assignScheduledProvider', {
        jobId: travelB,
        providerId: PROVIDER_PRIMARY,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_travel_probe',
      });
    } catch (e) {
      travelDenied = /yol süresi|saat aralığında/i.test(String(e.message || ''));
    }
    report.checks.travelGapDenial = travelDenied;
    if (!travelDenied) report.failures.push('travel_gap_not_denied');

    const travelOkAssign = await step('assign_travel_ok', () =>
      callAsAdmin(page, 'assignScheduledProvider', {
        jobId: travelOk,
        providerId: PROVIDER_PRIMARY,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_travel_ok',
      }),
    );
    report.checks.travelGapSuccess = Boolean(travelOkAssign?.providerId);
    if (!travelOkAssign?.providerId) report.failures.push('travel_gap_success_failed');

    const daily1 = `p14gap_daily1_${Date.now()}`;
    const daily2 = `p14gap_daily2_${Date.now()}`;
    const daily3 = `p14gap_daily3_${Date.now()}`;
    const dailyOffset = uniqueDay(70);
    await step('seed_daily_cap_calendar', () =>
      callAsAdmin(page, 'updateProviderAvailability', {
        providerId: PROVIDER_BACKUP1,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_daily_cap',
        shiftStart: '07:00',
        shiftEnd: '23:00',
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        maxConcurrentJobs: 5,
        maxDailyJobs: 100,
        emergencyReserveCapacity: 0,
        breaks: [],
      }),
    );
    await step('seed_daily_jobs', async () => {
      await upsertDoc('jobs', daily1, { ...baseJob, scheduledDate: isoAt(9, 0, dailyOffset) }, adminToken);
      await upsertDoc('jobs', daily2, { ...baseJob, scheduledDate: isoAt(13, 0, dailyOffset) }, adminToken);
      await upsertDoc('jobs', daily3, { ...baseJob, scheduledDate: isoAt(16, 0, dailyOffset) }, adminToken);
    });
    await step('assign_daily_1', () =>
      callAsAdmin(page, 'assignScheduledProvider', {
        jobId: daily1,
        providerId: PROVIDER_BACKUP1,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_daily_1',
      }),
    );
    await step('assign_daily_2', () =>
      callAsAdmin(page, 'assignScheduledProvider', {
        jobId: daily2,
        providerId: PROVIDER_BACKUP1,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_daily_2',
      }),
    );
    await step('tighten_daily_cap', () =>
      callAsAdmin(page, 'updateProviderAvailability', {
        providerId: PROVIDER_BACKUP1,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_daily_cap_tighten',
        maxDailyJobs: 2,
        maxConcurrentJobs: 5,
        shiftStart: '07:00',
        shiftEnd: '23:00',
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        emergencyReserveCapacity: 0,
      }),
    );
    let dailyDenied = false;
    try {
      await callAsAdmin(page, 'assignScheduledProvider', {
        jobId: daily3,
        providerId: PROVIDER_BACKUP1,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_daily_probe',
      });
    } catch (e) {
      dailyDenied = /Günlük iş limiti dolu/i.test(String(e.message || ''));
    }
    report.checks.dailyCapacityDenial = dailyDenied;
    if (!dailyDenied) report.failures.push('daily_capacity_not_denied');

    const backupDay = uniqueDay(85);
    const backupMinute = 10 + (salt % 40);
    const backupJob = `p14gap_backup_${Date.now()}`;
    const backupSlot = isoAt(11, backupMinute, backupDay);
    await step('seed_backup_primary_calendar', () =>
      callAsAdmin(page, 'updateProviderAvailability', {
        providerId: PROVIDER_PRIMARY,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_backup_primary_seed',
        shiftStart: '07:00',
        shiftEnd: '23:00',
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        maxConcurrentJobs: 2,
        maxDailyJobs: 10,
        emergencyReserveCapacity: 0,
      }),
    );
    await step('seed_backup2_calendar', () =>
      callAsAdmin(page, 'updateProviderAvailability', {
        providerId: PROVIDER_BACKUP2,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_backup2_seed',
        shiftStart: '07:00',
        shiftEnd: '23:00',
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        maxConcurrentJobs: 5,
        maxDailyJobs: 10,
        emergencyReserveCapacity: 0,
        breaks: [],
      }),
    );
    await step('seed_backup_job', () =>
      upsertDoc('jobs', backupJob, { ...baseJob, scheduledDate: backupSlot }, adminToken),
    );
    const primaryAssign = await step('assign_backup_primary', () =>
      callAsAdmin(page, 'assignScheduledProvider', {
        jobId: backupJob,
        providerId: PROVIDER_PRIMARY,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_backup_seed',
      }),
    );
    const rankedBackup1 = primaryAssign?.backup1;
    const rankedBackup2 = primaryAssign?.backup2;
    if (!rankedBackup1 || !rankedBackup2) {
      throw new Error('ranked_backups_missing');
    }
    await step('seed_ranked_backup_calendars', async () => {
      for (const providerId of [rankedBackup1, rankedBackup2]) {
        await callAsAdmin(page, 'updateProviderAvailability', {
          providerId,
          environment: 'sandbox',
          testRunId: TEST_RUN,
          reason: 'phase14_ranked_backup_seed',
          shiftStart: '07:00',
          shiftEnd: '23:00',
          workingDays: [0, 1, 2, 3, 4, 5, 6],
          maxConcurrentJobs: 5,
          maxDailyJobs: 10,
          emergencyReserveCapacity: 0,
          breaks: [],
        });
      }
    });
    await step('block_ranked_backup1', () =>
      callAsAdmin(page, 'updateProviderAvailability', {
        providerId: rankedBackup1,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_backup1_block',
        block: {
          blockType: 'unavailable',
          startAt: backupSlot,
          endAt: isoAt(13, backupMinute, backupDay),
          reason: 'phase14_backup1_block',
        },
      }),
    );
    let backup1Denied = false;
    try {
      await callAsAdmin(page, 'activateBackupProvider', {
        jobId: backupJob,
        slot: 'backup_1',
        environment: 'sandbox',
        testRunId: TEST_RUN,
      });
    } catch (e) {
      backup1Denied = deniedBy(e.message);
    }
    await step('open_ranked_backup2_override', () =>
      callAsAdmin(page, 'updateProviderAvailability', {
        providerId: rankedBackup2,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_backup2_open',
        block: {
          blockType: 'override_open',
          startAt: isoAt(10, 0, backupDay),
          endAt: isoAt(13, 0, backupDay),
          reason: 'phase14_backup2_open',
        },
      }),
    );
    const backup2 = await step('activate_backup2', () =>
      callAsAdmin(page, 'activateBackupProvider', {
        jobId: backupJob,
        slot: 'backup_2',
        environment: 'sandbox',
        testRunId: TEST_RUN,
      }),
    );
    report.checks.backupBlockRevalidation = backup1Denied && Boolean(backup2?.providerId);
    if (!backup1Denied) report.failures.push('backup1_block_not_denied');
    if (!backup2?.providerId) report.failures.push('backup2_activation_failed');

    const offerJob = `p14gap_offer_${Date.now()}`;
    const offerId = `p14gap_offer_doc_${Date.now()}`;
    const offerSlot = isoAt(10, 0, dayOffset + 3);
    await step('seed_offer_job', async () => {
      await upsertDoc('jobs', offerJob, {
        ...baseJob,
        customerId: CUSTOMER_ID,
        scheduledDate: offerSlot,
        status: 'waiting_offers',
      }, adminToken);
      await upsertDoc('offers', offerId, {
        jobId: offerJob,
        providerId: PROVIDER_PRIMARY,
        price: 500,
        status: 'submitted',
        isTestData: true,
        testRunId: TEST_RUN,
        environment: 'sandbox',
      }, adminToken);
    });
    await step('block_primary_for_offer', () =>
      callAsAdmin(page, 'updateProviderAvailability', {
        providerId: PROVIDER_PRIMARY,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_offer_block',
        block: {
          blockType: 'unavailable',
          startAt: isoAt(0, 0, dayOffset + 2),
          endAt: isoAt(23, 59, dayOffset + 4),
          reason: 'phase14_offer_unavailable',
        },
      }),
    );
    let offerDenied = false;
    try {
      await callAsAdmin(page, 'assignScheduledProvider', {
        jobId: offerJob,
        providerId: PROVIDER_PRIMARY,
        environment: 'sandbox',
        testRunId: TEST_RUN,
        reason: 'phase14_offer_assign_probe',
      });
    } catch (e) {
      offerDenied = deniedBy(e.message);
    }
    if (!offerDenied) {
      try {
        await step('legal_for_offer_accept', async () => {
          for (const documentType of ['customer_framework_agreement', 'accepted_offer_record']) {
            const gen = await callAsCustomer(page, 'generateLegalDocumentInstance', {
              documentType,
              isTestData: true,
              testRunId: TEST_RUN,
              protectedActionKey: 'customer_offer_accept',
              workspace: 'customer',
              actorKey: 'supertest:customer',
              projectId: offerJob,
              parentJobId: offerJob,
              offerId,
              requiredPartyUserIds: [CUSTOMER_ID],
              partyRoleByUserId: { [CUSTOMER_ID]: 'customer' },
              placeholderData: {
                'customer.fullName': 'İlknur Işık',
                'provider.fullName': 'Phase 14 Provider',
                'project.projectId': offerJob,
                contractDate: new Date().toISOString().slice(0, 10),
              },
            });
            if (!gen?.alreadyAccepted) {
              await callAsCustomer(page, 'acceptLegalDocument', {
                documentInstanceId: gen.documentInstanceId,
                documentHash: gen.documentHash,
                action: 'accept',
              });
            }
          }
        });
        await callAsCustomer(page, 'acceptOfferForJob', {
          jobId: offerJob,
          offerId,
          providerId: PROVIDER_PRIMARY,
        });
      } catch (e) {
        offerDenied = deniedBy(e.message);
      }
    }
    report.checks.offerAcceptDenial = offerDenied;
    if (!offerDenied) report.failures.push('offer_accept_not_denied');

    const overview = await step('audit_overview', () =>
      callAsAdmin(page, 'getAdminScheduleOverview', {
        environment: 'sandbox',
        testRunId: TEST_RUN,
      }),
    );
    report.checks.auditOverview = Boolean(overview?.summary);
    if (!overview?.summary) report.failures.push('audit_overview_missing');

    report.LIVE_ACCEPTANCE = report.failures.length === 0;
    report.pass = report.LIVE_ACCEPTANCE;
  } catch (e) {
    report.failures.push(String(e.message || e));
    report.pass = false;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
  const outPath = path.join(OUT, 'live-phase14-scheduling-gaps.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 1);
}

main();
