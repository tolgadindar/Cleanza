/**
 * Phase 13 emergency ranking + invitation live gate (isolated sandbox).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const TEST_RUN = 'AeZFpUZSoFhXpJxG0pWG';
const ADMIN_EMAIL = 'tolgaadindaar3535@gmail.com';
const OUT = path.resolve(__dirname, '../../.tool-results/phase13-live');
const DEBUG_PORTS = (process.env.CLEANZA_CHROME_DEBUG_PORT || '64579,49317,62823').split(',');

const IDS = {
  provPrimary: 'p13prov_pri',
  provBackup1: 'p13prov_b1',
  provBackup2: 'p13prov_b2',
  provFullCap: 'p13prov_full',
  jobEmergency: 'p13job_emrg',
};

function readFirebaseWebConfig() {
  const src = fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8');
  const pick = (key) => src.match(new RegExp(`${key}:\\s*'([^']+)'`))?.[1];
  return {
    apiKey: pick('apiKey'),
    authDomain: pick('authDomain'),
    projectId: pick('projectId'),
    storageBucket: pick('storageBucket'),
    messagingSenderId: pick('messagingSenderId'),
    appId: pick('appId'),
  };
}

async function readPersistedFirebaseAuth(page) {
  return page.evaluate(async () => {
    const openDb = () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('firebaseLocalStorageDb');
        req.onerror = () => reject(req.error || new Error('indexedDB open failed'));
        req.onsuccess = () => resolve(req.result);
      });
    const db = await openDb();
    const rows = await new Promise((resolve, reject) => {
      const tx = db.transaction('firebaseLocalStorage', 'readonly');
      const req = tx.objectStore('firebaseLocalStorage').getAll();
      req.onerror = () => reject(req.error || new Error('indexedDB read failed'));
      req.onsuccess = () => resolve(req.result || []);
    });
    for (const row of rows) {
      if (!String(row.fbase_key || '').includes('authUser')) continue;
      const raw = row.value;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const email = String(parsed?.email || '').toLowerCase();
      const token = parsed?.stsTokenManager?.accessToken;
      if (email && token) return { email, token };
    }
    return null;
  });
}

async function callInBrowser(page, name, data) {
  const persisted = await readPersistedFirebaseAuth(page);
  if (!persisted?.token) throw new Error('Flutter admin auth not found in IndexedDB');
  if (persisted.email !== ADMIN_EMAIL) {
    throw new Error(`Expected admin ${ADMIN_EMAIL}, found ${persisted.email || 'unknown'}`);
  }
  return page.evaluate(
    async ({ name, data, region }) => {
      if (typeof firebase === 'undefined' || !firebase.app) {
        throw new Error('Flutter firebase runtime unavailable');
      }
      const result = await firebase.app().functions(region).httpsCallable(name)(data);
      return result.data;
    },
    { name, data, region: REGION },
  );
}

async function connectAdminPage() {
  for (const port of DEBUG_PORTS) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port.trim()}`, { timeout: 15000 });
      const pages = browser.contexts().flatMap((c) => c.pages());
      for (const page of pages.filter((p) => p.url().includes('localhost:5000'))) {
        const body = await page.locator('body').innerText().catch(() => '');
        const auth = await readPersistedFirebaseAuth(page).catch(() => null);
        if (body.includes(ADMIN_EMAIL) || auth?.email === ADMIN_EMAIL) {
          return { port: port.trim(), page, browser };
        }
      }
    } catch (_) {}
  }
  throw new Error('Admin CRM session not found');
}

function sensitiveExposure(value) {
  const text = JSON.stringify(value);
  const patterns = [
    /PHASE13_PRIVATE_HOME/,
    /PRIVATE_HOME_SHOULD_NOT_LEAK/,
    /@test\.cleanza\.local/,
    /\+90555/,
    /taxNumber/,
    /iban/i,
  ];
  return patterns.reduce((count, pattern) => count + (text.match(pattern) || []).length, 0);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    testRunId: TEST_RUN,
    ids: IDS,
    checks: {},
    failures: [],
    sensitiveDataExposure: 0,
    productionDataAffected: false,
  };

  execFileSync('node', ['tool/phase13_e2e/phase13_backend_live_gate.js'], {
    cwd: path.resolve(__dirname, '../..'),
    stdio: 'pipe',
  });
  const backend = JSON.parse(fs.readFileSync(path.join(OUT, 'backend-live-gate.json'), 'utf8'));
  report.checks.backendPrimary = backend.checks.emergencyPrimary;
  report.checks.backendBackup1 = backend.checks.emergencyBackup1;
  report.checks.backendBackup2 = backend.checks.emergencyBackup2;
  report.checks.backendIneligibleExclusions = backend.checks.ineligibleExclusions;
  report.checks.fullCapacityExclusionReason = backend.checks.fullCapacityExclusionReason;

  const { page } = await connectAdminPage();
  let emergency;
  try {
    emergency = await callInBrowser(page, 'getAdminEmergencyCandidates', {
      jobId: IDS.jobEmergency,
      testRunId: TEST_RUN,
      environment: 'sandbox',
    });
  } catch (e) {
    report.failures.push(`getAdminEmergencyCandidates:${e.message}`);
    emergency = { candidates: [], exclusions: [] };
  }

  const list = emergency.candidates || [];
  const exclusions = emergency.exclusions || [];
  report.checks.emergencyPrimary = list[0]?.id === IDS.provPrimary;
  report.checks.emergencyBackup1 = list[1]?.id === IDS.provBackup1;
  report.checks.emergencyBackup2 = list[2]?.id === IDS.provBackup2;
  report.checks.ineligibleExclusions = !list.some((c) =>
    ['p13prov_susp', 'p13prov_unav', 'p13prov_exp', IDS.provFullCap].includes(c.id),
  );
  report.checks.fullCapacityExcluded = !list.some((c) => c.id === IDS.provFullCap);
  report.checks.exclusionReasonFullCapacity = exclusions.some(
    (row) => row.id === IDS.provFullCap && row.exclusionReason === 'FULL_CAPACITY',
  );

  report.sensitiveDataExposure += sensitiveExposure(emergency);

  let invitationOk = false;
  let duplicateDenied = false;
  let capacityRevalidation = false;
  if (list[0]?.id) {
    const invitationId = `${IDS.jobEmergency}_${list[0].id}`;
    try {
      await callInBrowser(page, 'sendAdminEmergencyInvitation', {
        jobId: IDS.jobEmergency,
        providerId: list[0].id,
        testRunId: TEST_RUN,
        environment: 'sandbox',
        approximateDistanceKm: list[0].approximateDistanceKm ?? 1,
        reason: 'Phase 13 emergency live gate invitation',
      });
      invitationOk = true;
    } catch (e) {
      report.failures.push(`invitation:${e.message}`);
    }
    try {
      await callInBrowser(page, 'sendAdminEmergencyInvitation', {
        jobId: IDS.jobEmergency,
        providerId: list[0].id,
        testRunId: TEST_RUN,
        environment: 'sandbox',
        approximateDistanceKm: list[0].approximateDistanceKm ?? 1,
        reason: 'duplicate probe',
      });
    } catch (e) {
      duplicateDenied = /already-exists|daha önce/i.test(String(e.message));
    }
    try {
      await callInBrowser(page, 'sendAdminEmergencyInvitation', {
        jobId: IDS.jobEmergency,
        providerId: IDS.provFullCap,
        testRunId: TEST_RUN,
        environment: 'sandbox',
        approximateDistanceKm: 0.5,
        reason: 'full capacity revalidation probe',
      });
    } catch (e) {
      capacityRevalidation = /kapasite|uygun değil|failed-precondition/i.test(String(e.message));
    }
    report.checks.invitationAudit = invitationOk;
    report.checks.duplicateDenial = duplicateDenied;
    report.checks.capacityRevalidation = capacityRevalidation;
    report.checks.invitationId = invitationId;
  }

  fs.writeFileSync(path.join(OUT, 'emergency-live-gate.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
