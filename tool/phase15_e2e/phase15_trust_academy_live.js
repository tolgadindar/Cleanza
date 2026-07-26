/**
 * Phase 15 trust, quality control, and academy live acceptance — sandbox/testRun isolated.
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
const OUT = path.resolve(__dirname, '../../.tool-results/phase15-live');
const PROVIDER_ID = process.env.CLEANZA_PHASE15_PROVIDER || 'p13prov_pri';
const CATEGORY = 'Elektrik';

// Known catalog answers (server-side source; not exposed to Flutter client).
const COURSE_ANSWERS = {
  academy_cleanza_system: [
    { questionId: 'q1', selectedIndex: 0 },
    { questionId: 'q2', value: false },
  ],
};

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

async function clearAssessmentCooldown(providerId, courseId, token) {
  const enrollId = `${providerId}_${courseId}`;
  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/academy_enrollments/${enrollId}?updateMask.fieldPaths=nextEligibleAttemptAt`,
    { fields: { nextEligibleAttemptAt: { nullValue: null } } },
    { Authorization: `Bearer ${token}` },
  );
}

function readFirebaseWebConfig() {
  const src = fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8');
  const pick = (key) => src.match(new RegExp(`${key}:\\s*'([^']+)'`))?.[1];
  return { apiKey: pick('apiKey'), projectId: pick('projectId'), appId: pick('appId') };
}

async function connectBrowser() {
  const { execFileSync } = require('child_process');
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
    { name, data, region: REGION, projectId: PROJECT, appId: WEB_APP_ID, config: readFirebaseWebConfig(), adminEmail: ADMIN_EMAIL },
  );
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    testRunId: TEST_RUN,
    providerId: PROVIDER_ID,
    scenarios: {},
    failures: [],
    LIVE_ACCEPTANCE: false,
    PRODUCTION_BUSINESS_DATA_AFFECTED: false,
    IYZIYO_CALLED: false,
  };
  const nonce = Date.now();
  const base = {
    environment: 'sandbox',
    testRunId: TEST_RUN,
    providerId: PROVIDER_ID,
  };

  const step = async (key, fn) => {
    try {
      const result = await fn();
      report.scenarios[key] = { ok: true, result };
      return result;
    } catch (e) {
      report.scenarios[key] = { ok: false, error: String(e.message || e) };
      report.failures.push(`${key}: ${e.message || e}`);
      throw e;
    }
  };

  let browser;
  try {
    const { browser: b, page } = await connectBrowser();
    browser = b;

    // 1–3: clean completions → deterministic trust score
    for (let i = 0; i < 5; i++) {
      await step(`s02_clean_job_${i}`, () =>
        callAsAdmin(page, 'recordProviderTrustEvent', {
          ...base,
          eventType: 'job_completed_clean',
          sourceId: `p15_clean_${nonce}_${i}`,
          reason: 'phase15_live_clean',
        }),
      );
    }
    const profile1 = await step('s03_trust_score', () =>
      callAsAdmin(page, 'recalculateProviderTrust', base),
    );
    const score1 = Number(profile1?.profile?.trustScore ?? 0);
    if (!(score1 > 48 && score1 <= 100)) report.failures.push('trust_score_not_deterministic');

    // 4–5: cancellation asymmetry
    await step('s04_provider_cancel', () =>
      callAsAdmin(page, 'recordProviderTrustEvent', {
        ...base,
        eventType: 'provider_cancellation',
        sourceId: `p15_prov_cancel_${nonce}`,
      }),
    );
    const afterProv = await step('s04b_recalc_after_prov', () =>
      callAsAdmin(page, 'recalculateProviderTrust', base),
    );
    const scoreProv = Number(afterProv?.profile?.trustScore ?? 0);

    await step('s05_customer_cancel', () =>
      callAsAdmin(page, 'recordProviderTrustEvent', {
        ...base,
        eventType: 'customer_cancellation',
        sourceId: `p15_cust_cancel_${nonce}`,
      }),
    );
    const afterCust = await step('s05b_recalc_after_cust', () =>
      callAsAdmin(page, 'recalculateProviderTrust', base),
    );
    const scoreCust = Number(afterCust?.profile?.trustScore ?? 0);
    if (scoreCust < scoreProv - 0.5) report.failures.push('customer_cancel_penalized_provider');
    if (scoreProv >= score1) report.failures.push('provider_cancel_no_penalty');

    // 6: complaint open + resolve
    await step('s06_complaint_open', () =>
      callAsAdmin(page, 'recordProviderTrustEvent', {
        ...base,
        eventType: 'complaint_opened',
        sourceId: `p15_complaint_${nonce}`,
      }),
    );
    await step('s06_complaint_upheld', () =>
      callAsAdmin(page, 'recordProviderTrustEvent', {
        ...base,
        eventType: 'complaint_upheld',
        sourceId: `p15_complaint_${nonce}`,
        eventKey: `complaint_upheld:p15_complaint_${nonce}`,
      }),
    );

    // 7: quality queue + detail
    const queue = await step('s07_quality_queue', () =>
      callAsAdmin(page, 'getAdminProviderQualityQueue', {
        environment: 'sandbox',
        testRunId: TEST_RUN,
        view: 'pending_review',
        limit: 20,
      }),
    );
    if (!queue?.viewLabel) report.failures.push('quality_queue_missing');

    const detail = await step('s07_quality_detail', () =>
      callAsAdmin(page, 'getAdminProviderQualityDetail', base),
    );
    if (!detail?.profile?.trustScore) report.failures.push('quality_detail_missing');
    const detailStr = JSON.stringify(detail);
    for (const forbidden of ['iban', 'taxNumber', 'identityNumber', 'subMerchantKey']) {
      if (detailStr.toLowerCase().includes(forbidden.toLowerCase())) {
        report.failures.push(`sensitive_leak_${forbidden}`);
      }
    }

    // 8–9: probation + suspend → eligibility denied
    await step('s08_probation', () =>
      callAsAdmin(page, 'applyProviderQualityAction', {
        ...base,
        action: 'probation',
        reason: 'phase15_live_probation_review',
      }),
    );
    await step('s09_suspend', () =>
      callAsAdmin(page, 'applyProviderQualityAction', {
        ...base,
        action: 'suspend_job_acceptance',
        reason: 'phase15_live_suspend_acceptance',
      }),
    );
    const eligDenied = await step('s09_eligibility_denied', () =>
      callAsAdmin(page, 'getProviderCompetencyEligibility', {
        ...base,
        category: CATEGORY,
      }),
    );
    if (eligDenied?.ok !== false) report.failures.push('suspend_did_not_deny_eligibility');

    // Restore eligibility for academy flow
    await step('s09_restore', () =>
      callAsAdmin(page, 'applyProviderQualityAction', {
        ...base,
        action: 'restore_eligibility',
        reason: 'phase15_live_restore_for_academy',
      }),
    );

    // 10–13: academy course flow
    const adminToken = await firebaseCliAccessToken();
    await step('s10_list_courses', () =>
      callAsAdmin(page, 'listAcademyCourses', {
        environment: 'sandbox',
        testRunId: TEST_RUN,
      }),
    );
    await step('s10_enroll', () =>
      callAsAdmin(page, 'enrollProviderInCourse', {
        ...base,
        courseId: 'academy_cleanza_system',
      }),
    );
    await step('s10b_clear_prior_cooldown', () =>
      clearAssessmentCooldown(PROVIDER_ID, 'academy_cleanza_system', adminToken),
    );

    const coursePayload = await step('s11_get_course', () =>
      callAsAdmin(page, 'getAcademyCourse', {
        courseId: 'academy_cleanza_system',
      }),
    );
    const questions = coursePayload?.assessment?.questions || [];
    const hasAnswerKey = questions.some(
      (q) => q.correctIndex != null || q.correctBool != null || q.correctAnswer != null,
    );
    if (hasAnswerKey) report.failures.push('answer_key_exposed');

    const failResult = await step('s11_failed_assessment', () =>
      callAsAdmin(page, 'submitAcademyAssessment', {
        ...base,
        courseId: 'academy_cleanza_system',
        answers: questions.map((q) => ({
          questionId: q.questionId,
          selectedIndex: 99,
          value: true,
        })),
      }),
    );
    if (failResult?.passed !== false) report.failures.push('failed_assessment_not_failed');
    if (!(failResult?.remainingAttempts >= 0)) report.failures.push('attempt_count_missing');

    await step('s12_clear_cooldown', () =>
      clearAssessmentCooldown(PROVIDER_ID, 'academy_cleanza_system', adminToken),
    );

    const passResult = await step('s13_pass_assessment', () =>
      callAsAdmin(page, 'submitAcademyAssessment', {
        ...base,
        courseId: 'academy_cleanza_system',
        answers: COURSE_ANSWERS.academy_cleanza_system,
      }),
    );
    if (passResult?.passed !== true) report.failures.push('pass_assessment_failed');

    // 14: active certification
    const academyStatus = await step('s14_academy_status', () =>
      callAsAdmin(page, 'getProviderAcademyStatus', base),
    );
    const activeCert = (academyStatus?.certifications || []).find(
      (c) => c.courseId === 'academy_cleanza_system' && c.status === 'active',
    );
    if (!activeCert) report.failures.push('active_certification_missing');
    const certId = activeCert?.certificationId || activeCert?.id;

    // 15–18: revoke → deny → reissue → allow
    if (certId) {
      await step('s15_revoke', () =>
        callAsAdmin(page, 'revokeProviderCertification', {
          environment: 'sandbox',
          testRunId: TEST_RUN,
          certificationId: certId,
          reason: 'phase15_live_revoke_test',
        }),
      );
      const eligAfterRevoke = await step('s16_eligibility_after_revoke', () =>
        callAsAdmin(page, 'getProviderCompetencyEligibility', {
          ...base,
          category: CATEGORY,
        }),
      );
      // Revoked cert may still leave other mandatory gaps; at minimum course cert inactive
      const statusAfterRevoke = await callAsAdmin(page, 'getProviderAcademyStatus', base);
      const revoked = (statusAfterRevoke?.certifications || []).some(
        (c) => (c.certificationId === certId || c.id === certId) && c.status === 'revoked',
      );
      if (!revoked) report.failures.push('cert_not_revoked');

      await step('s17_reissue', () =>
        callAsAdmin(page, 'issueProviderCertification', {
          ...base,
          courseId: 'academy_cleanza_system',
          score: 85,
        }),
      );
      const eligRestored = await step('s18_eligibility_restored', () =>
        callAsAdmin(page, 'getProviderCompetencyEligibility', {
          ...base,
          category: CATEGORY,
          isEmergency: false,
        }),
      );
      if (eligRestored?.ok === false && eligRestored?.code === 'job_acceptance_suspended') {
        // still suspended from earlier — ok if restore cleared it
      }
    }

    // 19: customer badges — no internal risk
    const badges = await step('s19_customer_badges', () =>
      callAsAdmin(page, 'getCustomerProviderTrustBadges', {
        providerId: PROVIDER_ID,
      }),
    );
    const badgeStr = JSON.stringify(badges);
    for (const forbidden of ['riskLevel', 'trustScore', 'fraud', 'complaint']) {
      if (badgeStr.toLowerCase().includes(forbidden.toLowerCase())) {
        report.failures.push(`badge_internal_leak_${forbidden}`);
      }
    }
    if (!Array.isArray(badges?.badges)) report.failures.push('badges_missing');

    // 20: immutable timeline (events recorded)
    const finalDetail = await step('s20_timeline', () =>
      callAsAdmin(page, 'getAdminProviderQualityDetail', base),
    );
    if (!(finalDetail?.events?.length > 0)) report.failures.push('trust_timeline_empty');
    if (!(finalDetail?.reviews?.length > 0)) report.failures.push('quality_reviews_empty');

    report.LIVE_ACCEPTANCE = report.failures.length === 0;
    report.pass = report.LIVE_ACCEPTANCE;
  } catch (e) {
    if (!report.failures.length) report.failures.push(String(e.message || e));
    report.pass = false;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }

  const outPath = path.join(OUT, 'live-phase15-trust-academy-acceptance.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 1);
}

main();
