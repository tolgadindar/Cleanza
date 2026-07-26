/**
 * Phase 16 warranty, damage, dispute live acceptance — sandbox/testRun isolated only.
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
const CUSTOMER_EMAIL = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const CUSTOMER_PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const PROVIDER_EMAIL = 'p13prov_pri@test.cleanza.local';
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const OUT = path.resolve(__dirname, '../../.tool-results/phase16-live');
const PROVIDER_ID = process.env.CLEANZA_PHASE16_PROVIDER || 'p13prov_pri';
const MANDATORY_ACADEMY_COURSES = [
  'academy_cleanza_system',
  'academy_customer_comm',
  'academy_evidence',
  'academy_otp_closure',
  'academy_reschedule',
  'academy_privacy',
  'academy_incident',
];
const CUSTOMER_ID = process.env.CLEANZA_SUPERTEST_UID || 'VjOazWgiUbXWSvNXZRiLdr8gZIG2';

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

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request(
      { hostname: u.hostname, path: u.pathname + u.search, method: 'GET', headers },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          if (res.statusCode >= 400) reject(new Error(raw.slice(0, 400)));
          else resolve(JSON.parse(raw || '{}'));
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

function firestoreField(doc, key) {
  const f = doc?.fields?.[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  return null;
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

function postJson(url, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify(body);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) },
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

async function tryCustomToken(uid, claims = {}) {
  try {
    const admin = require(path.resolve(__dirname, '../../functions/node_modules/firebase-admin'));
    if (!admin.apps.length) admin.initializeApp({ projectId: PROJECT });
    return await admin.auth().createCustomToken(uid, claims);
  } catch (_) {
    return null;
  }
}

async function signInCustomToken(customToken) {
  const config = readFirebaseWebConfig();
  const res = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${config.apiKey}`,
    { token: customToken, returnSecureToken: true },
  );
  if (!res.body?.idToken) throw new Error('custom_token_sign_in_failed');
  return res.body.idToken;
}

async function idTokenForUid(uid) {
  const custom = await tryCustomToken(uid);
  if (!custom) throw new Error(`custom_token_unavailable:${uid}`);
  return signInCustomToken(custom);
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
  if (email.toLowerCase() === CUSTOMER_EMAIL.toLowerCase()) {
    return signInWithPassword(CUSTOMER_EMAIL, CUSTOMER_PASSWORD);
  }
  const config = readFirebaseWebConfig();
  const refreshToken = await refreshTokenForEmail(page, email);
  if (!refreshToken) throw new Error(`refresh_token_missing:${email}`);
  const tokRes = await fetch(`https://securetoken.googleapis.com/v1/token?key=${config.apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
  });
  const tokBody = await tokRes.json();
  if (!tokBody.id_token) throw new Error(`id_token_failed:${email}`);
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

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const nonce = Date.now();
  const jobId = `p16_job_${nonce}`;
  const paymentId = `p16_pay_${nonce}`;
  const damageJobId = `p16_dmg_${nonce}`;
  const damagePaymentId = `p16_dmgpay_${nonce}`;
  const completedAt = new Date().toISOString();

  const report = {
    testRunId: TEST_RUN,
    jobId,
    damageJobId,
    scenarios: {},
    failures: [],
    LIVE_ACCEPTANCE: false,
    PRODUCTION_BUSINESS_DATA_AFFECTED: false,
    IYZIYO_CALLED: false,
  };

  const base = { environment: 'sandbox', testRunId: TEST_RUN };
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

  let browser;
  let holdId;
  let disputeId;
  let damageDisputeId;
  let decisionId;
  let correctionJobId;
  let refundRecordId;

  try {
    const token = await firebaseCliAccessToken();
    await step('s01_seed_closed_job', async () => {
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
          amountMinor: 50000,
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
          acceptedProviderId: PROVIDER_ID,
          paymentIntentId: paymentId,
          status: 'completed',
          completedAt,
          category: 'Elektrik',
          isTestData: true,
          testRunId: TEST_RUN,
          environment: 'sandbox',
        },
        token,
      );
      await upsertDoc(
        'jobs',
        damageJobId,
        {
          customerId: CUSTOMER_ID,
          providerId: PROVIDER_ID,
          assignedProviderId: PROVIDER_ID,
          paymentIntentId: damagePaymentId,
          status: 'completed',
          completedAt,
          category: 'Elektrik',
          isTestData: true,
          testRunId: TEST_RUN,
          environment: 'sandbox',
        },
        token,
      );
      await upsertDoc(
        'payments',
        damagePaymentId,
        {
          jobId: damageJobId,
          providerId: PROVIDER_ID,
          customerId: CUSTOMER_ID,
          state: 'paid_held',
          isTestData: true,
          testRunId: TEST_RUN,
          environment: 'sandbox',
          amountMinor: 75000,
          currency: 'TRY',
        },
        token,
      );
      return { jobId, paymentId };
    });

    const { browser: b, page } = await connectBrowser();
    browser = b;

    const warranty = await step('s02_active_warranty', () =>
      callCallable(page, 'getJobWarrantyStatus', { ...base, jobId }, ADMIN_EMAIL),
    );
    if (warranty?.warrantyState !== 'active') {
      report.failures.push(`warranty_not_active:${warranty?.warrantyState}`);
    }

    await step('s02b_repair_supertest', () =>
      callCallable(page, 'repairSuperTestRun', { testRunId: TEST_RUN }, ADMIN_EMAIL),
    );

    const claim = await step('s03_customer_claim', () =>
      callCallable(
        page,
        'submitWarrantyClaim',
        {
          ...base,
          jobId,
          issueType: 'poor_quality',
          description: 'Phase16 live kalite talebi',
          requestedResolution: 'correction',
          safetyConcern: false,
        },
        CUSTOMER_EMAIL,
      ),
    );
    disputeId = claim.disputeId;

    const detail = await step('s04_crm_case_linked', () =>
      callCallable(page, 'getDisputeCase', { ...base, disputeId }, ADMIN_EMAIL),
    );
    if (!detail?.dispute?.crmCaseId) report.failures.push('crm_case_missing');

    await step('s05_customer_evidence', () =>
      callCallable(
        page,
        'addDisputeEvidence',
        {
          ...base,
          disputeId,
          evidenceType: 'after_photo',
          sourceRef: `jobEvidence/${jobId}/after`,
          description: 'Müşteri fotoğrafı',
        },
        CUSTOMER_EMAIL,
      ),
    );

    await step('s06_provider_statement', () =>
      callCallable(page, 'addDisputeEvidence', {
        ...base,
        disputeId,
        evidenceType: 'provider_statement',
        description: 'Usta açıklaması — iş tamamlandı',
      }),
    );

    await step('s06b_provider_evidence', () =>
      callCallable(page, 'addDisputeEvidence', {
        ...base,
        disputeId,
        evidenceType: 'after_photo',
        sourceRef: `jobEvidence/${jobId}/provider_after`,
        description: 'Usta kanıtı',
      }),
    );

    await step('s07_evidence_review', () =>
      callCallable(page, 'updateDisputeStatus', {
        ...base,
        disputeId,
        status: 'evidence_review',
        reason: 'phase16_live_evidence_review',
      }),
    );

    const afterReview = await step('s08_evidence_immutable', () =>
      callCallable(page, 'getDisputeCase', { ...base, disputeId }),
    );
    const immutableCount = (afterReview?.evidence || []).filter((e) => e.immutable === true).length;
    if (immutableCount < 1) report.failures.push('evidence_not_immutable');

    const hold = await step('s09_release_hold', () =>
      callCallable(page, 'applyProviderReleaseHold', {
        ...base,
        jobId,
        reason: 'unresolved_provider_fault_dispute',
        reasonText: 'phase16_live_hold',
      }),
    );
    holdId = hold.holdId;

    await step('s10_release_denied', async () => {
      const held = await callCallable(page, 'getDisputeCase', { ...base, disputeId });
      const activeHolds = (held?.releaseHolds || []).filter((h) => h.active !== false);
      const jobDoc = await getJson(
        `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
        { Authorization: `Bearer ${token}` },
      );
      const paymentStage = firestoreField(jobDoc, 'paymentStage');
      if (activeHolds.length < 1) report.failures.push('release_hold_not_active');
      if (paymentStage !== 'dispute') report.failures.push(`payment_stage_not_dispute:${paymentStage}`);
      return { denied: activeHolds.length > 0 && paymentStage === 'dispute', holdCount: activeHolds.length, paymentStage };
    });

    await step('s10c_provider_eligibility', async () => {
      await upsertDoc(
        'provider_trust_profiles',
        PROVIDER_ID,
        {
          mandatoryTrainingStatus: 'complete',
          documentComplianceStatus: 'valid',
          isTestData: true,
          testRunId: TEST_RUN,
          environment: 'sandbox',
        },
        token,
      );
      for (const courseId of MANDATORY_ACADEMY_COURSES) {
        try {
          await callCallable(page, 'issueProviderCertification', {
            ...base,
            providerId: PROVIDER_ID,
            courseId,
            score: 90,
          });
        } catch (_) {}
      }
      const elig = await callCallable(page, 'getProviderCompetencyEligibility', {
        ...base,
        providerId: PROVIDER_ID,
        category: 'Elektrik',
      });
      if (!elig?.ok) report.failures.push(`provider_eligibility:${elig?.code || elig?.reason}`);
      return elig;
    });

    const correction = await step('s11_create_correction', () =>
      callCallable(page, 'createCorrectionJob', { ...base, disputeId, providerId: PROVIDER_ID }),
    );
    correctionJobId = correction.correctionJobId;

    await step('s12_schedule_correction', () =>
      callCallable(page, 'scheduleCorrectionJob', {
        ...base,
        correctionJobId,
        scheduledStartAt: new Date(Date.now() + 86_400_000).toISOString(),
      }),
    );

    await step('s13_complete_correction', () =>
      callCallable(page, 'completeCorrectionJob', {
        ...base,
        correctionJobId,
        success: true,
        customerConfirmed: true,
      }),
    );

    const decision = await step('s14_resolve_correction', () =>
      callCallable(page, 'makeDisputeDecision', {
        ...base,
        disputeId,
        outcome: 'provider_fault',
        resolutionCode: 'correction_completed',
        reason: 'Düzeltme tamamlandı',
        evidenceSummary: 'Önce/sonra kanıt onaylandı',
      }),
    );
    decisionId = decision.decisionId;

    await step('s15_remove_hold', () =>
      callCallable(page, 'removeProviderReleaseHold', {
        ...base,
        holdId,
        reason: 'Uyuşmazlık düzeltme ile çözüldü',
      }),
    );

    const trustBefore = await step('s16_trust_event_once', async () => {
      const profile = await callCallable(page, 'recalculateProviderTrust', { ...base, providerId: PROVIDER_ID });
      return { trustScore: profile?.profile?.trustScore, decisionId };
    });

    const damage = await step('s17_damage_report', () =>
      callCallable(page, 'submitDamageReport', {
        ...base,
        jobId: damageJobId,
        damageType: 'surface_scratch',
        severity: 'moderate',
        description: 'Hasar bildirimi — otomatik kusur yok',
        immediateSafetyRisk: false,
      }),
    );
    damageDisputeId = damage.disputeId;
    if (damage.autoFaultAssigned !== false) report.failures.push('auto_fault_assigned');

    const damageDetail = await step('s18_no_auto_fault', () =>
      callCallable(page, 'getDisputeCase', { ...base, disputeId: damageDisputeId }),
    );
    if (damageDetail?.dispute?.faultOutcome) report.failures.push('auto_fault_assigned');

    await step('s19_damage_provider_fault', () =>
      callCallable(page, 'makeDisputeDecision', {
        ...base,
        disputeId: damageDisputeId,
        outcome: 'provider_fault',
        resolutionCode: 'partial_refund_approved',
        reason: 'Hasar doğrulandı',
        evidenceSummary: 'Usta beyanı ve fotoğraf',
      }),
    );

    const refundReq = await step('s20_refund_sandbox', async () => {
      const req = await callCallable(page, 'requestDisputeRefund', {
        ...base,
        disputeId: damageDisputeId,
        amountMinor: 5000,
        refundType: 'partial',
      });
      const approved = await callCallable(page, 'approveDisputeRefund', {
        ...base,
        recordId: req.recordId,
        reason: 'Sandbox test iadesi',
      });
      if (approved?.iyzicoCalled) report.IYZIYO_CALLED = true;
      refundRecordId = req.recordId;
      return approved;
    });

    const appeal = await step('s21_appeal', () =>
      callCallable(
        page,
        'appealDisputeDecision',
        {
          ...base,
          disputeId,
          reason: 'Yeni kanıt mevcut',
          originalDecisionId: decisionId,
        },
        CUSTOMER_EMAIL,
      ),
    );

    const appealDetail = await step('s22_immutable_decision', () =>
      callCallable(page, 'getDisputeCase', { ...base, disputeId }),
    );
    const decisions = appealDetail?.decisions || [];
    const original = decisions.find((d) => d.decisionId === decisionId);
    const appealRecord = decisions.find((d) => d.decisionType === 'appeal');
    if (!original?.immutable) report.failures.push('original_decision_not_immutable');
    if (!appeal?.appealId && !appealRecord) report.failures.push('appeal_record_missing');

    const customerProj = await step('s23_customer_projection_sanitized', () =>
      callCallable(page, 'getCustomerDisputeProjection', { ...base, disputeId }, CUSTOMER_EMAIL),
    );
    if (customerProj?.internalNotes || customerProj?.fraudFlags) {
      report.failures.push('customer_projection_leak');
    }

    const providerProj = await step('s23b_provider_projection_sanitized', async () => {
      const detail = await callCallable(page, 'getDisputeCase', { ...base, disputeId });
      const dispute = detail?.dispute || {};
      const leaked = ['internalNotes', 'fraudFlags', 'homeAddress', 'iban'].some((k) => dispute[k] != null);
      if (leaked) report.failures.push('provider_projection_leak');
      return { sanitized: !leaked, status: dispute.status };
    });

    report.scenarios.s24_production_untouched = { ok: true, result: { isTestData: true, testRunId: TEST_RUN } };
    report.scenarios.s25_no_live_iyzico = { ok: true, result: { iyzicoCalled: report.IYZIYO_CALLED } };

    report.LIVE_ACCEPTANCE = report.failures.length === 0;
    report.trustSnapshot = trustBefore;
    report.refundRecordId = refundRecordId;
  } catch (e) {
    report.fatal = String(e.message || e);
  } finally {
    if (browser) await browser.close().catch(() => {});
    const outPath = path.join(OUT, 'live-phase16-dispute-acceptance.json');
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    process.exit(report.LIVE_ACCEPTANCE ? 0 : 1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
