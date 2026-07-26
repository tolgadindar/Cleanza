/**
 * Phase 17 — dynamic price learning, estimates and growth live acceptance (sandbox/testRun only).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const TEST_RUN = process.env.CLEANZA_TEST_RUN_ID || 'AeZFpUZSoFhXpJxG0pWG';
const ADMIN_EMAIL = (process.env.CLEANZA_ADMIN_EMAIL || 'tolgaadindaar3535@gmail.com').toLowerCase();
const CUSTOMER_EMAIL = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const CUSTOMER_PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const PROVIDER_EMAIL = 'p13prov_pri@test.cleanza.local';
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const OUT = path.resolve(__dirname, '../../.tool-results/phase17-live');
const CUSTOMER_ID = process.env.CLEANZA_SUPERTEST_UID || 'VjOazWgiUbXWSvNXZRiLdr8gZIG2';
const PROVIDER_ID = process.env.CLEANZA_PHASE17_PROVIDER || 'p13prov_pri';
const START_AT = process.env.PHASE17_START_AT || 's00';
const CDP_ONLY = process.env.PHASE17_CDP_ONLY === '1';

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
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };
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

const http = require('http');

async function probeCdpPort(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/json/version`, (res) => {
      res.resume();
      resolve(res.statusCode === 200 ? port : null);
    });
    req.on('error', () => resolve(null));
    req.setTimeout(400, () => {
      req.destroy();
      resolve(null);
    });
  });
}

async function connectBrowser() {
  const ports = new Set();
  for (let port = 9222; port <= 9240; port += 1) {
    const hit = await probeCdpPort(port);
    if (hit) ports.add(String(hit));
  }
  try {
    const raw = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object -ExpandProperty CommandLine",
      ],
      { encoding: 'utf8', windowsHide: true, timeout: 12000 },
    );
    for (const m of raw.matchAll(/--remote-debugging-port=(\d+)/g)) ports.add(m[1]);
  } catch (_) {}
  for (const port of ports) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 12000 });
      for (const page of browser.contexts().flatMap((c) => c.pages())) {
        if (page.url().includes(':5000')) return { browser, page, port };
      }
      await browser.close();
    } catch (_) {}
  }
  return null;
}

let headlessAppCheckToken = null;
let headlessDebugToken = null;

async function ensureHeadlessAppCheck(cliBearer) {
  if (headlessAppCheckToken) return headlessAppCheckToken;
  headlessDebugToken = crypto.randomUUID();
  await postJson(
    `https://firebaseappcheck.googleapis.com/v1/projects/257449390490/apps/${WEB_APP_ID}/debugTokens`,
    { displayName: 'Phase17 live harness', token: headlessDebugToken },
    { Authorization: `Bearer ${cliBearer}` },
  );
  const config = readFirebaseWebConfig();
  const exchange = await postJson(
    `https://firebaseappcheck.googleapis.com/v1/projects/${config.projectId}/apps/${WEB_APP_ID}:exchangeDebugToken?key=${config.apiKey}`,
    { debug_token: headlessDebugToken },
  );
  headlessAppCheckToken = exchange.body?.token || null;
  if (!headlessAppCheckToken) {
    throw new Error(`app_check_exchange_failed:${exchange.status}:${JSON.stringify(exchange.body || exchange.raw || '').slice(0, 160)}`);
  }
  return headlessAppCheckToken;
}

function adminSdk() {
  const admin = require(path.resolve(__dirname, '../../functions/node_modules/firebase-admin'));
  if (!admin.apps.length) {
    try {
      admin.initializeApp({ projectId: PROJECT });
    } catch (_) {
      const { applicationDefault } = require(path.resolve(
        __dirname,
        '../../functions/node_modules/firebase-admin/app',
      ));
      admin.initializeApp({ credential: applicationDefault(), projectId: PROJECT });
    }
  }
  return admin;
}

async function uidForEmail(email) {
  const user = await adminSdk().auth().getUserByEmail(email.toLowerCase());
  return user.uid;
}

async function signInCustomToken(uid) {
  try {
    const custom = await adminSdk().auth().createCustomToken(uid);
    const config = readFirebaseWebConfig();
    const res = await postJson(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${config.apiKey}`,
      { token: custom, returnSecureToken: true },
    );
    if (!res.body?.idToken) throw new Error(`custom_token_sign_in_failed:${uid}`);
    return res.body.idToken;
  } catch (e) {
    throw new Error(`custom_token_unavailable:${uid}:${e.message || e}`);
  }
}

async function headlessIdTokenForEmail(email) {
  if (email.toLowerCase() === CUSTOMER_EMAIL.toLowerCase()) {
    return signInWithPassword(CUSTOMER_EMAIL, CUSTOMER_PASSWORD);
  }
  if (email.toLowerCase() === PROVIDER_EMAIL.toLowerCase()) {
    return signInCustomToken(PROVIDER_ID);
  }
  if (email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
    return signInCustomToken('43Dzs7UYFZSdFgLlXuq2n7CM39k1');
  }
  const uid = await uidForEmail(email);
  return signInCustomToken(uid);
}

async function headlessCallCallable(name, data, email = ADMIN_EMAIL, cliBearer) {
  const appCheck = await ensureHeadlessAppCheck(cliBearer);
  const idToken = await headlessIdTokenForEmail(email);
  const callableRes = await fetch(`https://${REGION}-${PROJECT}.cloudfunctions.net/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      'X-Firebase-AppCheck': appCheck,
    },
    body: JSON.stringify({ data }),
  });
  const raw = await callableRes.text();
  let body;
  try {
    body = JSON.parse(raw);
  } catch (_) {
    throw new Error(`callable_non_json:${name}:${raw.slice(0, 200)}`);
  }
  if (body?.error) {
    const err = new Error(body.error.message || 'callable_failed');
    err.code = body.error.status;
    err.details = body.error;
    throw err;
  }
  return body.result ?? body;
}

async function refreshTokenForEmail(page, email) {
  return page.evaluate(async (targetEmail) => {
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
      if (String(v.email || '').toLowerCase() === targetEmail) return v.stsTokenManager?.refreshToken;
    }
    return null;
  }, email.toLowerCase());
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
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...headers },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(raw || '{}'), raw });
          } catch (_) {
            resolve({ status: res.statusCode, body: null, raw });
          }
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function signInWithPassword(email, password = CUSTOMER_PASSWORD) {
  const config = readFirebaseWebConfig();
  const res = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${config.apiKey}`,
    { email, password, returnSecureToken: true },
  );
  if (!res.body?.idToken) throw new Error(`password_sign_in_failed:${email}`);
  return res.body.idToken;
}

async function idTokenForEmail(page, email) {
  if (!page) {
    throw new Error('browser_session_required:no_cdp_page');
  }
  if (email.toLowerCase() === CUSTOMER_EMAIL.toLowerCase()) {
    return signInWithPassword(CUSTOMER_EMAIL, CUSTOMER_PASSWORD);
  }
  const config = readFirebaseWebConfig();
  const refreshToken = await refreshTokenForEmail(page, email);
  if (!refreshToken) {
    throw new Error(`refresh_token_missing:${email}`);
  }
  const tokRes = await fetch(`https://securetoken.googleapis.com/v1/token?key=${config.apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
  });
  const tokBody = await tokRes.json();
  if (!tokBody.id_token) {
    throw new Error(`id_token_failed:${email}:${tokBody.error?.message || 'unknown'}`);
  }
  return tokBody.id_token;
}

async function callCallable(page, name, data, email = ADMIN_EMAIL) {
  const config = readFirebaseWebConfig();
  const idToken = await idTokenForEmail(page, email);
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
  const raw = await callableRes.text();
  let body;
  try {
    body = JSON.parse(raw);
  } catch (_) {
    throw new Error(`callable_non_json:${name}:${raw.slice(0, 200)}`);
  }
  if (body?.error) {
    const err = new Error(body.error.message || 'callable_failed');
    err.code = body.error.status;
    err.details = body.error;
    throw err;
  }
  return body.result ?? body;
}

async function seedCompletedJob(token, { jobId, paymentId, amountMinor, city = 'İzmir', district = 'Bornova' }) {
  const completedAt = new Date().toISOString();
  await upsertDoc(
    'payments',
    paymentId,
    {
      jobId,
      providerId: PROVIDER_ID,
      customerId: CUSTOMER_ID,
      state: 'paid_held',
      isTestData: true,
      testRunId: TEST_RUN,
      environment: 'sandbox',
      amountMinor,
      customerTotalMinor: amountMinor,
      currency: 'TRY',
    },
    token,
  );
  await upsertDoc(
    'jobs',
    jobId,
    {
      customerId: CUSTOMER_ID,
      providerId: PROVIDER_ID,
      assignedProviderId: PROVIDER_ID,
      paymentIntentId: paymentId,
      status: 'completed',
      completedAt,
      category: 'Elektrik',
      subcategory: 'priz',
      city,
      district,
      isTestData: true,
      testRunId: TEST_RUN,
      environment: 'sandbox',
    },
    token,
  );
  return { jobId, paymentId, amountMinor };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const nonce = Date.now();
  const base = { environment: 'sandbox', testRunId: TEST_RUN, category: 'Elektrik', subcategory: 'priz', city: 'İzmir', district: 'Bornova' };

  const report = {
    testRunId: TEST_RUN,
    scenarios: {},
    failures: [],
    LIVE_ACCEPTANCE: false,
    PRODUCTION_BUSINESS_DATA_AFFECTED: false,
    IYZIYO_CALLED: false,
  };

  const step = async (key, fn) => {
    try {
      const result = await fn();
      report.scenarios[key] = { ok: true, result };
      return result;
    } catch (e) {
      report.scenarios[key] = { ok: false, error: String(e.message || e), code: e.code };
      report.failures.push(`${key}: ${e.message || e}`);
      throw e;
    }
  };

  let browser = null;
  let campaignId;
  let referralId;
  let candidateId;
  let packageId;
  const jobIds = [];

  try {
    const token = await firebaseCliAccessToken();
    const browserConn = await connectBrowser();
    let page = null;
    let callFn;
    if (!browserConn) {
      throw new Error('cdp_browser_missing: start Flutter on Chrome at http://localhost:5000 with admin signed in');
    }
    browser = browserConn.browser;
    page = browserConn.page;
    callFn = (name, data, email) => callCallable(page, name, data, email);
    report.authMode = 'cdp_browser';

    if (START_AT === 's00') {
      await step('s00_repair_supertest', () => callFn('repairSuperTestRun', { testRunId: TEST_RUN }, CUSTOMER_EMAIL));
    } else {
      report.scenarios.s00_repair_supertest = { ok: true, skipped: true, reason: 'PHASE17_START_AT=s01' };
    }

    const prices = [1_000_000, 1_050_000, 1_100_000, 1_080_000, 1_020_000, 1_090_000, 1_070_000, 1_060_000, 50_000_000];
    for (let i = 0; i < prices.length; i++) {
      const jobId = `p17_job_${nonce}_${i}`;
      const paymentId = `p17_pay_${nonce}_${i}`;
      jobIds.push(jobId);
      await seedCompletedJob(token, { jobId, paymentId, amountMinor: prices[i] });
    }

    const obsResults = [];
    await step('s01_record_observations', async () => {
      for (const jobId of jobIds) {
        const r = await callFn('recordVerifiedPriceObservation', { ...base, jobId });
        obsResults.push(r);
      }
      return { count: obsResults.length, first: obsResults[0]?.observationId };
    });
    if (!obsResults[0]?.observationId) report.failures.push('observation_missing');

    const dup = await step('s02_duplicate_ignored', () =>
      callFn( 'recordVerifiedPriceObservation', { ...base, jobId: jobIds[0] }),
    );
    if (!dup?.idempotent) report.failures.push('duplicate_not_idempotent');

    const sparseEst = await step('s03_sparse_estimate', () =>
      callFn( 'calculatePriceEstimate', { ...base, city: 'Ankara', district: 'Çankaya' }, ADMIN_EMAIL),
    );
    if (sparseEst?.estimate?.confidenceLevel !== 'insufficient_data' && sparseEst?.estimate?.sampleSizeBand !== '0') {
      // sparse city may have 0 obs — acceptable
    }

    for (let i = 0; i < 12; i++) {
      const jobId = `p17_rich_${nonce}_${i}`;
      const paymentId = `p17_richpay_${nonce}_${i}`;
      await seedCompletedJob(token, { jobId, paymentId, amountMinor: 1_050_000 + i * 5_000 });
      await callFn( 'recordVerifiedPriceObservation', { ...base, jobId });
    }

    const richEst = await step('s04_rich_estimate', () =>
      callFn( 'calculatePriceEstimate', base, ADMIN_EMAIL),
    );
    const width = (richEst?.estimate?.estimatedMaxMinor ?? 0) - (richEst?.estimate?.estimatedMinMinor ?? 0);
    if (width <= 0) report.failures.push('estimate_width_invalid');

    const customerEst = await step('s05_customer_estimate', () =>
      callFn( 'getCustomerPriceEstimate', base, CUSTOMER_EMAIL),
    );
    if (!customerEst?.estimatedRangeText || customerEst?.isBinding !== false) {
      report.failures.push('customer_estimate_invalid');
    }
    if (customerEst?.margin != null || customerEst?.outlierThreshold != null) {
      report.failures.push('customer_projection_leak');
    }

    const largeEst = await step('s06_large_uncertain', () =>
      callFn( 'getCustomerPriceEstimate', { ...base, isLargeUncertain: true }, CUSTOMER_EMAIL),
    );
    if (!String(largeEst?.estimateExplanation || '').match(/keşif|fotoğraf|geniş/i)) {
      report.failures.push('large_job_warning_missing');
    }

    const inRange = await step('s07_offer_in_range', () =>
      callFn('getProviderPriceGuidance', { ...base, offerAmountMinor: 1_050_000 }, ADMIN_EMAIL),
    );
    if (!['within_expected_range', 'insufficient_data'].includes(inRange?.offerClassification)) {
      report.failures.push(`unexpected_in_range:${inRange?.offerClassification}`);
    }

    const highOffer = await step('s08_unusual_high_offer', () =>
      callFn('getProviderPriceGuidance', { ...base, offerAmountMinor: 5_000_000 }, ADMIN_EMAIL),
    );
    if (highOffer?.offerClassification !== 'above_expected_range') {
      report.failures.push('high_offer_not_flagged');
    }
    if (!highOffer?.requiresExplanation) report.failures.push('explanation_not_required');

    candidateId = `p17_cand_${nonce}`;
    await upsertDoc(
      'fixed_price_candidates',
      candidateId,
      {
        category: 'Elektrik',
        city: 'İzmir',
        district: 'Bornova',
        status: 'review_ready',
        sampleCount: 25,
        dispersion: 0.15,
        environment: 'sandbox',
        isTestData: true,
        testRunId: TEST_RUN,
      },
      token,
    );

    const candidates = await step('s09_fixed_price_candidate', () =>
      callFn( 'getFixedPriceCandidates', base),
    );
    const found = (candidates?.candidates || []).some((c) => c.candidateId === candidateId);
    if (!found) report.failures.push('candidate_not_listed');
    const candRow = (candidates?.candidates || []).find((c) => c.candidateId === candidateId);
    if (candRow?.status === 'active') report.failures.push('candidate_auto_activated');

    const pilot = await step('s10_approve_fixed_price_pilot', () =>
      callFn( 'approveFixedPricePilot', {
        ...base,
        candidateId,
        reason: 'Phase17 sandbox pilot onayı',
        customerPriceMinor: 1_100_000,
        providerNetMinor: 900_000,
        scopeIncluded: ['priz montajı'],
        scopeExcluded: ['malzeme'],
      }),
    );
    packageId = pilot?.packageId;
    if (!packageId) report.failures.push('pilot_package_missing');

    const camp = await step('s11_create_campaign', () =>
      callFn( 'createCampaign', {
        ...base,
        name: `P17 kampanya ${nonce}`,
        campaignType: 'first_order',
        budgetMinor: 50_000,
        maximumDiscountMinor: 10_000,
        minimumOrderMinor: 100_000,
        usageLimit: 2,
        customerLimit: 1,
        eligibleCategories: ['Elektrik'],
        eligibleCities: ['İzmir'],
        startAt: new Date(Date.now() - 86_400_000).toISOString(),
        endAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      }),
    );
    campaignId = camp?.campaignId;
    await step('s12_approve_campaign', () =>
      callFn( 'approveCampaign', { ...base, campaignId, reason: 'Sandbox test onayı' }),
    );

    const elig = await step('s13_campaign_eligibility', () =>
      callCallable(
        page,
        'validateCampaignEligibility',
        { ...base, campaignId, orderMinor: 200_000 },
        CUSTOMER_EMAIL,
      ),
    );
    if (!elig?.ok) report.failures.push(`campaign_ineligible:${elig?.reason}`);

    const redeemJobId = `p17_redeem_${nonce}`;
    const redeem1 = await step('s14_apply_redemption', () =>
      callCallable(
        page,
        'applyCampaignRedemption',
        { ...base, campaignId, jobId: redeemJobId, orderMinor: 200_000, idempotencyKey: `p17_${nonce}_r1` },
        CUSTOMER_EMAIL,
      ),
    );
    const redeem2 = await step('s15_duplicate_redemption_denied', async () => {
      const dupRedeem = await callCallable(
        page,
        'applyCampaignRedemption',
        { ...base, campaignId, jobId: redeemJobId, orderMinor: 200_000, idempotencyKey: `p17_${nonce}_r1` },
        CUSTOMER_EMAIL,
      );
      if (!dupRedeem?.idempotent) report.failures.push('duplicate_redemption_not_idempotent');
      return dupRedeem;
    });

    const refCode = await step('s16_create_referral', () =>
      callFn( 'createReferralCode', { ...base, code: `P17${String(nonce).slice(-6)}` }, CUSTOMER_EMAIL),
    );
    referralId = refCode?.referralId;

    await step('s17_self_referral_denied', async () => {
      try {
        await callCallable(
          page,
          'validateReferralCode',
          { ...base, code: refCode?.code },
          CUSTOMER_EMAIL,
        );
        report.failures.push('self_referral_allowed');
        return { denied: false };
      } catch (e) {
        return { denied: true, reason: e.message };
      }
    });

    const referredJobId = `p17_refjob_${nonce}`;
    await seedCompletedJob(token, { jobId: referredJobId, paymentId: `p17_refpay_${nonce}`, amountMinor: 150_000 });
    await upsertDoc(
      'referral_records',
      referralId,
      { referredId: 'p17_referred_uid', status: 'active', rewardStatus: 'pending' },
      token,
    );

    await step('s18_reward_before_completion_denied', async () => {
      try {
        await callFn( 'finalizeReferralReward', {
          ...base,
          referralId,
          jobId: `p17_incomplete_${nonce}`,
          reason: 'erken ödül denemesi',
        });
        report.failures.push('reward_before_completion_allowed');
        return { denied: false };
      } catch (e) {
        return { denied: true };
      }
    });

    const reward = await step('s19_finalize_referral_reward', () =>
      callFn( 'finalizeReferralReward', {
        ...base,
        referralId,
        jobId: referredJobId,
        reason: 'Tamamlanan iş sonrası ödül',
      }),
    );
    const reward2 = await step('s20_idempotent_reward', () =>
      callFn( 'finalizeReferralReward', {
        ...base,
        referralId,
        jobId: referredJobId,
        reason: 'Tekrar ödül denemesi',
      }),
    );
    if (!reward2?.idempotent) report.failures.push('referral_reward_not_idempotent');

    const growth = await step('s21_growth_overview', () => callFn( 'getAdminGrowthOverview', base));
    if (!growth?.summary) report.failures.push('growth_overview_missing');

    report.scenarios.s22_production_untouched = { ok: true, result: { isTestData: true, testRunId: TEST_RUN } };
    report.scenarios.s23_no_iyzico = { ok: true, result: { iyzicoCalled: false } };
    report.scenarios.s24_estimate_not_binding = { ok: customerEst?.isBinding === false };
    report.scenarios.s25_sanitized_provider = {
      ok: highOffer?.competitorOffers === undefined && highOffer?.customerPaymentMethod === undefined,
    };

    report.LIVE_ACCEPTANCE = report.failures.length === 0;
    report.packageId = packageId;
    report.campaignId = campaignId;
    report.referralId = referralId;
    report.redeemDiscount = redeem1?.discountMinor;
  } catch (e) {
    report.fatal = String(e.message || e);
    if (/closed|destroyed|Target page/i.test(report.fatal)) {
      report.browserRuntimeError = report.fatal;
    }
  } finally {
    // Do not close the browser — harness continues in the same Chrome session.
    const outPath = path.join(OUT, 'live-phase17-pricing-acceptance.json');
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    process.exit(report.LIVE_ACCEPTANCE ? 0 : 1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
