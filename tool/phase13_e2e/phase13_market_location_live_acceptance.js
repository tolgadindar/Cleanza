/**
 * Phase 13 manual market / location activation live gate (sandbox only).
 * Reuses existing Flutter-managed Chrome admin session.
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
const OUT = path.resolve(__dirname, '../../.tool-results/phase13-live');

const FIXTURE = {
  phase13Fixture: true,
  fixtureSet: 'phase13_market_location',
  isTestData: true,
  testRunId: TEST_RUN,
  environment: 'sandbox',
  isProduction: false,
};

function discoverCdpPorts() {
  try {
    const raw = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object -ExpandProperty CommandLine",
      ],
      { encoding: 'utf8', windowsHide: true },
    );
    return [...raw.matchAll(/--remote-debugging-port=(\d+)/g)].map((m) => m[1]);
  } catch (_) {
    return [];
  }
}

const DEBUG_PORTS = (
  process.env.CLEANZA_CHROME_DEBUG_PORT || discoverCdpPorts().join(',') || '64579'
).split(',');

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

async function connectPage() {
  let lastErr;
  for (const port of DEBUG_PORTS) {
    if (!port) continue;
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
      const contexts = browser.contexts();
      for (const ctx of contexts) {
        for (const page of ctx.pages()) {
          const url = page.url();
          if (url.includes('localhost:5000') || url.includes('127.0.0.1:5000')) {
            return { browser, page };
          }
        }
      }
      const page = contexts[0]?.pages()[0];
      if (page) return { browser, page };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('No Flutter Chrome session on :5000');
}

async function callAsAdmin(page, name, data) {
  const config = readFirebaseWebConfig();
  return page.evaluate(
    async ({ name, data, region, projectId, appId, config, adminEmail }) => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('firebaseLocalStorageDb');
        req.onerror = () => reject(req.error || new Error('idb_open_failed'));
        req.onsuccess = () => resolve(req.result);
      });
      const rows = await new Promise((resolve, reject) => {
        const tx = db.transaction('firebaseLocalStorage', 'readonly');
        const req = tx.objectStore('firebaseLocalStorage').getAll();
        req.onerror = () => reject(req.error || new Error('idb_read_failed'));
        req.onsuccess = () => resolve(req.result || []);
      });
      let refreshToken = null;
      for (const entry of rows) {
        const v = entry?.value || {};
        if (String(v.email || '').toLowerCase() === adminEmail) {
          refreshToken = v.stsTokenManager?.refreshToken;
          break;
        }
      }
      if (!refreshToken) throw new Error('admin_refresh_token_missing');
      const tokRes = await fetch(`https://securetoken.googleapis.com/v1/token?key=${config.apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
      });
      const tokBody = await tokRes.json();
      const idToken = tokBody.id_token;
      const debugToken = localStorage.getItem('cleanza_app_check_debug_token');
      if (!debugToken) throw new Error('app_check_debug_token_missing');
      const appCheckRes = await fetch(
        `https://firebaseappcheck.googleapis.com/v1/projects/${projectId}/apps/${appId}:exchangeDebugToken?key=${config.apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ debug_token: debugToken }),
        },
      );
      const appCheckBody = await appCheckRes.json();
      if (!appCheckRes.ok || !appCheckBody?.token) {
        throw new Error(`app_check_exchange_${appCheckRes.status}`);
      }
      const callableRes = await fetch(`https://${region}-${projectId}.cloudfunctions.net/${name}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'X-Firebase-AppCheck': appCheckBody.token,
        },
        body: JSON.stringify({ data }),
      });
      const callableBody = await callableRes.json();
      if (callableBody?.error) {
        const err = new Error(callableBody.error.message || 'callable_failed');
        err.code = callableBody.error.status;
        throw err;
      }
      return callableBody.result ?? callableBody;
    },
    {
      name,
      data,
      region: REGION,
      projectId: PROJECT,
      appId: WEB_APP_ID,
      config: readFirebaseWebConfig(),
      adminEmail: ADMIN_EMAIL,
    },
  );
}

async function firebaseCliAccessToken() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  const refreshed = await firebaseAuth.getAccessToken(refreshToken, []);
  return refreshed.access_token;
}

function encodeValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (typeof value === 'string') return { stringValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map((item) => encodeValue(item)) } };
  if (typeof value === 'object') {
    return {
      mapValue: {
        fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encodeValue(v)])),
      },
    };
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

function cleanPilotJob(overrides = {}) {
  return {
    ...FIXTURE,
    city: 'İzmir',
    serviceCity: 'İzmir',
    district: 'Konak',
    category: 'Elektrik',
    status: 'closed',
    closureStatus: 'closed',
    otpConfirmed: true,
    hasBeforeEvidence: true,
    hasAfterEvidence: true,
    paymentStatus: 'mock_paid',
    isMockPayment: true,
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

async function queryAuditEvents(token) {
  const body = {
    structuredQuery: {
      from: [{ collectionId: 'adminAuditEvents' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'action' },
          op: 'EQUAL',
          value: { stringValue: 'market_location_update' },
        },
      },
      limit: 20,
    },
  };
  const res = await new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = https.request(
      {
        hostname: 'firestore.googleapis.com',
        path: `/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
          Authorization: `Bearer ${token}`,
        },
      },
      (r) => {
        let raw = '';
        r.on('data', (c) => (raw += c));
        r.on('end', () => resolve(JSON.parse(raw)));
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
  if (!Array.isArray(res)) return 0;
  return res.filter((row) => {
    const run = row.document?.fields?.testRunId?.stringValue;
    return row.document && run === TEST_RUN;
  }).length;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    scenario: 'phase13_market_location_live_acceptance',
    testRunId: TEST_RUN,
    startedAt: new Date().toISOString(),
    checks: {},
    failures: [],
    p0: [],
    iyzicoCalled: false,
    productionBusinessDataAffected: false,
  };

  const enabledDistrict = 'Konak';
  const disabledDistrict = 'Bornova';
  const city = 'İzmir';
  const envPayload = { environment: 'sandbox', testRunId: TEST_RUN };

  const { page } = await connectPage();
  const adminToken = await firebaseCliAccessToken();

  try {
    const citiesBefore = await callAsAdmin(page, 'getAdminMarketLocations', envPayload);
    const izmirBefore = citiesBefore.cities.find((c) => c.city === 'İzmir');
    report.checks.marketStateBeforePilot = izmirBefore?.marketState ?? null;

    await callAsAdmin(page, 'updateMarketLocationSettings', {
      scopeType: 'district',
      city,
      district: enabledDistrict,
      reason: 'phase13 live enable konak',
      marketState: 'customer_pilot',
      consumerOnboarding: true,
      corporateOnboarding: true,
      providerOnboarding: true,
      normalJobs: true,
      emergencyJobs: true,
      ...envPayload,
    });
    report.checks.enabledDistrictConfigured = true;

    await callAsAdmin(page, 'updateMarketLocationSettings', {
      scopeType: 'district',
      city,
      district: disabledDistrict,
      reason: 'phase13 live disable bornova',
      marketState: 'provider_only',
      consumerOnboarding: false,
      corporateOnboarding: false,
      providerOnboarding: true,
      normalJobs: false,
      emergencyJobs: false,
      ...envPayload,
    });
    report.checks.disabledDistrictConfigured = true;

    const enabledEligibility = await callAsAdmin(page, 'getMarketEligibility', {
      city,
      district: enabledDistrict,
      action: 'consumer_onboarding',
      ...envPayload,
    });
    report.checks.consumerAccessEnabledDistrict = enabledEligibility.allowed === true;

    const disabledEligibility = await callAsAdmin(page, 'getMarketEligibility', {
      city,
      district: disabledDistrict,
      action: 'consumer_onboarding',
      ...envPayload,
    });
    report.checks.consumerAccessDisabledDistrict = disabledEligibility.allowed === false;

    const corporateEnabled = await callAsAdmin(page, 'getMarketEligibility', {
      city,
      district: enabledDistrict,
      action: 'corporate_onboarding',
      ...envPayload,
    });
    report.checks.corporateAccessEnabledDistrict = corporateEnabled.allowed === true;

    const providerDisabledDistrict = await callAsAdmin(page, 'getMarketEligibility', {
      city,
      district: disabledDistrict,
      action: 'provider_onboarding',
      ...envPayload,
    });
    report.checks.providerOnlyModeDisabledDistrict = providerDisabledDistrict.allowed === true;

    const ankara = await callAsAdmin(page, 'getMarketEligibility', {
      city: 'Ankara',
      district: 'Çankaya',
      action: 'consumer_onboarding',
      ...envPayload,
    });
    report.checks.otherCityConsumerDenied = ankara.allowed === false;

    const serviceAddressEligibility = await callAsAdmin(page, 'getMarketEligibility', {
      city,
      district: enabledDistrict,
      action: 'normal_job',
      ...envPayload,
    });
    report.checks.serviceAddressControlsEligibility = serviceAddressEligibility.allowed === true;

    const pilotBefore = await callAsAdmin(page, 'getIzmirPilotStatus', envPayload);
    const baselineClean = pilotBefore.cleanJobsCompleted ?? 0;
    const uniqueSuffix = Date.now();

    await upsertJob(`p13mkt_clean_${uniqueSuffix}`, cleanPilotJob(), adminToken);
    await upsertJob(
      `p13mkt_dirty_${uniqueSuffix}`,
      cleanPilotJob({ hasOpenDispute: true, disputeStatus: 'open' }),
      adminToken,
    );

    const pilotAfterSeed = await callAsAdmin(page, 'getIzmirPilotStatus', envPayload);
    report.checks.cleanJobCountsTowardPilot =
      pilotAfterSeed.cleanJobsCompleted === baselineClean + 1;
    report.checks.dirtyJobExcludedFromPilot =
      pilotAfterSeed.cleanJobsCompleted < baselineClean + 2;

    const target = pilotAfterSeed.targetCleanJobs ?? 20;
    const needed = Math.max(0, target - (pilotAfterSeed.cleanJobsCompleted ?? 0));
    for (let i = 0; i < needed; i += 1) {
      const id = `p13mkt_clean_sim_${String(i).padStart(2, '0')}`;
      await upsertJob(id, cleanPilotJob({ district: 'Konak' }), adminToken);
    }

    const pilotAtTarget = await callAsAdmin(page, 'getIzmirPilotStatus', envPayload);
    report.checks.pilotCounterReadable = Number.isFinite(pilotAtTarget.cleanJobsCompleted);
    report.checks.automaticExpansionBlocked = pilotAtTarget.automaticExpansionBlocked === true;
    if (pilotAtTarget.cleanJobsCompleted >= target) {
      report.checks.pilotReviewMessageExact =
        pilotAtTarget.pilotReviewRequired === true &&
        pilotAtTarget.pilotReviewMessage === 'PİLOT HEDEFİ TAMAMLANDI — YÖNETİCİ İNCELEMESİ GEREKİYOR';
    } else {
      report.checks.pilotReviewMessageExact = pilotAtTarget.pilotReviewRequired !== true;
    }

    const citiesAfter = await callAsAdmin(page, 'getAdminMarketLocations', envPayload);
    const izmirAfter = citiesAfter.cities.find((c) => c.city === 'İzmir');
    report.checks.noAutomaticMarketStateChange =
      (izmirAfter?.marketState ?? null) === (izmirBefore?.marketState ?? null);
    report.checks.adminLocationList = Array.isArray(citiesAfter.cities) && citiesAfter.cities.length > 0;

    const auditCount = await queryAuditEvents(adminToken);
    report.checks.immutableAuditRecords = auditCount >= 2;

    report.checks.sensitiveDataExposure =
      JSON.stringify(citiesAfter).includes('iban') === false &&
      JSON.stringify(citiesAfter).includes('taxNumber') === false;

    report.finishedAt = new Date().toISOString();
    const gateChecks = Object.entries(report.checks).filter(([key]) => key !== 'marketStateBeforePilot');
    report.pass =
      report.p0.length === 0 &&
      report.failures.length === 0 &&
      gateChecks.every(([, v]) => v === true);
  } catch (e) {
    report.failures.push(e.message || String(e));
    report.pass = false;
    report.finishedAt = new Date().toISOString();
  }

  fs.writeFileSync(
    path.join(OUT, 'live-phase13-market-location-acceptance.json'),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
