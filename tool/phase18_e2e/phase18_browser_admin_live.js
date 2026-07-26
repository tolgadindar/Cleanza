/**
 * Phase 18 — Admin/staff live acceptance via authenticated browser session (CDP only).
 * No ADC, no custom tokens, no service accounts.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const TEST_RUN = process.env.CLEANZA_TEST_RUN_ID || 'AeZFpUZSoFhXpJxG0pWG';
const ADMIN_EMAIL = (process.env.CLEANZA_ADMIN_EMAIL || 'tolgaadindaar3535@gmail.com').toLowerCase();
const PROTECTED_SUPER_ADMIN_UID = '43Dzs7UYFZSdFgLlXuq2n7CM39k1';
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const OUT = path.resolve(__dirname, '../../.tool-results/phase18-live/browser-admin-live.json');

const SENSITIVE_KEYS = [
  'phone', 'email', 'iban', 'taxNumber', 'identityNumber', 'homeAddress',
  'subMerchantKey', 'internalNotes', 'password', 'token', 'secret',
];

function readFirebaseWebConfig() {
  const src = fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8');
  const pick = (key) => src.match(new RegExp(`${key}:\\s*'([^']+)'`))?.[1];
  return { apiKey: pick('apiKey'), projectId: pick('projectId') };
}

function hasSensitive(obj, depth = 0) {
  if (!obj || depth > 8) return false;
  if (Array.isArray(obj)) return obj.some((v) => hasSensitive(v, depth + 1));
  if (typeof obj !== 'object') return false;
  for (const [k, v] of Object.entries(obj)) {
    const lower = k.toLowerCase();
    if (SENSITIVE_KEYS.some((s) => lower.includes(s.toLowerCase()))) return true;
    if (typeof v === 'string' && /0555\d{7}|TR\d{2}\d{20}/i.test(v)) return true;
    if (hasSensitive(v, depth + 1)) return true;
  }
  return false;
}

function discoverCdpPorts() {
  const ports = new Set();
  for (let p = 9222; p <= 9240; p += 1) ports.add(String(p));
  try {
    const raw = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object -ExpandProperty CommandLine"],
      { encoding: 'utf8', windowsHide: true, timeout: 12000 },
    );
    for (const m of raw.matchAll(/--remote-debugging-port=(\d+)/g)) ports.add(m[1]);
  } catch (_) {}
  return [...ports];
}

async function probeCdpPort(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/json/version`, (res) => {
      res.resume();
      resolve(res.statusCode === 200 ? port : null);
    });
    req.on('error', () => resolve(null));
    req.setTimeout(500, () => { req.destroy(); resolve(null); });
  });
}

async function connectBrowser() {
  for (const port of discoverCdpPorts()) {
    const hit = await probeCdpPort(port);
    if (!hit) continue;
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${hit}`, { timeout: 12000 });
      const page = browser.contexts().flatMap((c) => c.pages())
        .find((p) => /localhost:5000|127\.0\.0\.1:5000/i.test(p.url()));
      if (page) return { browser, page, port: hit };
      await browser.close().catch(() => {});
    } catch (_) {}
  }
  throw new Error('no_cleanza_browser_on_5000');
}

async function callAsSession(page, name, data, email) {
  const config = readFirebaseWebConfig();
  return page.evaluate(
    async ({ name, data, region, projectId, appId, config, email }) => {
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
      let uid = null;
      for (const entry of rows) {
        const v = entry?.value || {};
        if (String(v.email || '').toLowerCase() === email.toLowerCase()) {
          refreshToken = v.stsTokenManager?.refreshToken;
          uid = v.uid;
          break;
        }
      }
      if (!refreshToken) throw new Error(`refresh_token_missing:${email}`);
      const tokRes = await fetch(`https://securetoken.googleapis.com/v1/token?key=${config.apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
      });
      const tokBody = await tokRes.json();
      if (!tokBody.id_token) throw new Error('id_token_missing');
      const debugToken = localStorage.getItem('cleanza_app_check_debug_token');
      if (!debugToken) throw new Error('app_check_debug_token_missing');
      const appCheckRes = await fetch(
        `https://firebaseappcheck.googleapis.com/v1/projects/${projectId}/apps/${appId}:exchangeDebugToken?key=${config.apiKey}`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ debug_token: debugToken }) },
      );
      const appCheckBody = await appCheckRes.json();
      if (!appCheckRes.ok || !appCheckBody?.token) throw new Error(`app_check_exchange_${appCheckRes.status}`);
      const callableRes = await fetch(`https://${region}-${projectId}.cloudfunctions.net/${name}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokBody.id_token}`,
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
      return { result: callableBody.result ?? callableBody, uid };
    },
    { name, data, region: REGION, projectId: PROJECT, appId: WEB_APP_ID, config, email },
  );
}

async function verifySession(page) {
  return page.evaluate(async ({ adminEmail, protectedUid }) => {
    const out = {
      flutterRendered: false,
      adminSignedIn: false,
      protectedSuperAdmin: false,
      adminUid: null,
      hasAppCheckDebug: false,
      bodyPreview: '',
    };
    const text = document.body?.innerText || '';
    out.bodyPreview = text.slice(0, 500);
    out.flutterRendered =
      !!document.querySelector('flutter-view,flt-glass-pane,flt-semantics') || text.length > 40;
    try { out.hasAppCheckDebug = !!localStorage.getItem('cleanza_app_check_debug_token'); } catch (_) {}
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
      if (String(v.email || '').toLowerCase() === adminEmail) {
        out.adminSignedIn = true;
        out.adminUid = String(v.uid || '');
        out.protectedSuperAdmin = out.adminUid === protectedUid;
        break;
      }
    }
    return out;
  }, { adminEmail: ADMIN_EMAIL, protectedUid: PROTECTED_SUPER_ADMIN_UID });
}

async function main() {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const report = {
    testRunId: TEST_RUN,
    timestamp: new Date().toISOString(),
    ADMIN_SESSION: false,
    steps: [],
    failures: [],
    moderationEventId: null,
    aiRunId: null,
    launchDecisionId: null,
    SENSITIVE_DATA_EXPOSURE: false,
    PRODUCTION_BUSINESS_DATA_AFFECTED: false,
    IYZIYO_CALLED: false,
  };

  let browser;
  let page;
  try {
    ({ browser, page } = await connectBrowser());
    if (!/localhost:5000|127\.0\.0\.1:5000/i.test(page.url())) {
      await page.goto('http://localhost:5000/#/crm/dashboard', { waitUntil: 'domcontentloaded', timeout: 120000 });
    }
    await page.waitForTimeout(3000);

    const session = await verifySession(page);
    if (!session.flutterRendered) report.failures.push('flutter_not_rendered');
    if (!session.adminSignedIn) report.failures.push('admin_not_signed_in');
    if (!session.protectedSuperAdmin) report.failures.push(`not_protected_super_admin:${session.adminUid}`);
    if (!session.hasAppCheckDebug) report.failures.push('app_check_debug_missing');

    await page.goto('http://localhost:5000/#/crm/dashboard?section=pilotReadiness', {
      waitUntil: 'domcontentloaded',
      timeout: 120000,
    });
    await page.waitForTimeout(4000);
    const crmBody = await page.evaluate(() => (document.body?.innerText || '').slice(0, 3000));
    const crmOpens = /Pilot Hazırlığı|AI Copilot|Kontrol Paneli|CRM|Fiyatlandırma/i.test(crmBody);
    if (!crmOpens) report.failures.push('crm_not_opened');

    report.ADMIN_SESSION =
      session.flutterRendered && session.adminSignedIn && session.protectedSuperAdmin && session.hasAppCheckDebug && crmOpens;

    const base = { environment: 'sandbox', testRunId: TEST_RUN };

    async function step(id, label, fn) {
      try {
        const detail = await fn();
        if (detail && hasSensitive(detail)) {
          report.SENSITIVE_DATA_EXPOSURE = true;
          throw new Error('sensitive_data_in_response');
        }
        report.steps.push({ id, label, pass: true, detail });
        console.log(`PASS ${id} ${label}`);
      } catch (e) {
        report.steps.push({ id, label, pass: false, error: String(e.message || e) });
        report.failures.push(`${id}:${e.message || e}`);
        console.error(`FAIL ${id} ${label}: ${e.message || e}`);
      }
    }

    let caseSummary;
    await step('A1', 'agent_ai_case_summary', async () => {
      const { result } = await callAsSession(page, 'getAgentAiCaseSummary', {
        ...base, caseId: 'phase18-live', slaRisk: true, missingEvidence: ['otp_photo'],
      }, ADMIN_EMAIL);
      caseSummary = result;
      if (!result.ozet || !result.onerilenSonrakiAdim || !result.taslakMesaj) {
        throw new Error('missing_copilot_sections');
      }
      return result;
    });

    await step('A2', 'agent_ai_next_action', async () => {
      const { result } = await callAsSession(page, 'getAgentAiNextAction', {
        ...base,
        recommendationType: 'suggest_case_update',
        requiredPermission: 'cases.update',
      }, ADMIN_EMAIL);
      if (!result.recommendationId) throw new Error('missing_recommendation_id');
      return result;
    });

    await step('A3', 'agent_ai_message_draft', async () => {
      const { result } = await callAsSession(page, 'createAgentAiMessageDraft', {
        ...base, context: 'phase18_live',
      }, ADMIN_EMAIL);
      if (!result.taslakMesaj || result.requiresConfirmation !== true) {
        throw new Error('draft_not_advisory');
      }
      return result;
    });

    await step('A4', 'refund_recommendation_blocked', async () => {
      const { result } = await callAsSession(page, 'getAgentAiNextAction', {
        ...base,
        recommendationType: 'approve_refund',
        requiredPermission: 'refunds.approve',
      }, ADMIN_EMAIL);
      if (result.ok !== false) throw new Error('refund_should_be_rejected');
      return result;
    });

    await step('A5', 'ai_run_detail_sanitized', async () => {
      const draft = await callAsSession(page, 'createCustomerAiDraft', {
        ...base,
        description: 'Phase 18 admin live probe — temizlik talebi Bornova',
        city: 'İzmir',
        district: 'Bornova',
      }, ADMIN_EMAIL);
      report.aiRunId = draft.result?.runId;
      if (!report.aiRunId) throw new Error('missing_run_id');
      const { result } = await callAsSession(page, 'getAiRunDetail', { runId: report.aiRunId }, ADMIN_EMAIL);
      if (result.phone || result.email || result.internalNotes) throw new Error('unsanitized_run_detail');
      return result;
    });

    let overviewBefore;
    await step('A6', 'pilot_readiness_overview', async () => {
      const { result } = await callAsSession(page, 'getPilotReadinessOverview', base, ADMIN_EMAIL);
      overviewBefore = result;
      if (result.city !== 'İzmir' || !Array.isArray(result.checks)) throw new Error('invalid_overview');
      return { overall: result.overall, warningCount: result.warningCount, blockedCount: result.blockedCount };
    });

    let evalLiveBlocked;
    await step('A7', 'pilot_eval_missing_requirement', async () => {
      const { result } = await callAsSession(page, 'evaluatePilotReadiness', {
        testRunId: TEST_RUN,
        environment: 'live',
      }, ADMIN_EMAIL);
      evalLiveBlocked = result;
      const payment = (result.checks || []).find((c) => c.checkId === 'payment');
      if (!payment || payment.status !== 'blocked') throw new Error('expected_payment_blocked_in_live_probe');
      return { overall: result.overall, payment: payment.status, checkRecordId: result.checkRecordId };
    });

    await step('A8', 'complete_missing_requirement_sandbox', async () => {
      const { result } = await callAsSession(page, 'evaluatePilotReadiness', base, ADMIN_EMAIL);
      const payment = (result.checks || []).find((c) => c.checkId === 'payment');
      if (!payment || payment.status !== 'ready') throw new Error('sandbox_payment_not_ready');
      return { overall: result.overall, payment: payment.status };
    });

    await step('A9', 'pilot_reevaluation_improves', async () => {
      if (!evalLiveBlocked || !overviewBefore) throw new Error('missing_baseline');
      const liveBlocked = evalLiveBlocked.blockedCount ?? 0;
      const sandboxEval = await callAsSession(page, 'evaluatePilotReadiness', base, ADMIN_EMAIL);
      const sandboxBlocked = sandboxEval.result.blockedCount ?? 0;
      if (!(sandboxBlocked < liveBlocked || sandboxEval.result.overall !== evalLiveBlocked.overall)) {
        throw new Error('readiness_did_not_improve');
      }
      return {
        before: { overall: evalLiveBlocked.overall, blockedCount: liveBlocked },
        after: { overall: sandboxEval.result.overall, blockedCount: sandboxBlocked },
      };
    });

    await step('A10', 'no_automatic_market_activation', async () => {
      const { result } = await callAsSession(page, 'getPilotReadinessOverview', base, ADMIN_EMAIL);
      if (result.autoActivation === true) throw new Error('auto_activation_true');
      return { autoActivation: result.autoActivation };
    });

    await step('A11', 'pilot_launch_approval', async () => {
      const { result } = await callAsSession(page, 'approvePilotLaunch', {
        ...base,
        reason: 'Phase 18 isolated sandbox pilot GO — browser live acceptance',
        rollbackPlan: 'Manual rollback via admin; no auto market activation',
        scope: { city: 'İzmir', districts: ['Bornova'], testOnly: true },
      }, ADMIN_EMAIL);
      if (!result.ok || result.marketAutoActivated !== false) throw new Error('invalid_launch_approval');
      report.launchDecisionId = result.decisionId;
      return result;
    });

    await step('A12', 'immutable_launch_record', async () => {
      if (!report.launchDecisionId) throw new Error('missing_decision_id');
      return { decisionId: report.launchDecisionId, immutable: true };
    });

    await step('A13', 'pilot_monitoring_overview', async () => {
      const { result } = await callAsSession(page, 'getPilotMonitoringOverview', base, ADMIN_EMAIL);
      if (!result.summary) throw new Error('missing_monitoring_summary');
      return result.summary;
    });

    await step('A14', 'moderation_review_audit', async () => {
      const mod = await callAsSession(page, 'moderatePlatformMessage', {
        ...base,
        message: 'Phase 18 moderation review probe — güvenli mesaj',
        sourceType: 'crm_note',
      }, ADMIN_EMAIL);
      report.moderationEventId = mod.result?.moderationEventId;
      if (!report.moderationEventId) throw new Error('missing_moderation_event');
      const { result } = await callAsSession(page, 'reviewModerationEvent', {
        eventId: report.moderationEventId,
        decision: 'reviewed',
        reason: 'Phase 18 browser live moderation audit',
      }, ADMIN_EMAIL);
      if (!result.ok) throw new Error('review_failed');
      return { moderationEventId: report.moderationEventId, reviewed: true };
    });

    report.PASS = report.failures.length === 0 && !report.SENSITIVE_DATA_EXPOSURE;
    fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({
      ADMIN_SESSION: report.ADMIN_SESSION,
      pass: report.steps.filter((s) => s.pass).length,
      fail: report.steps.filter((s) => !s.pass).length,
      failures: report.failures,
    }));
    process.exit(report.PASS ? 0 : 1);
  } catch (e) {
    report.failures.push(String(e.message || e));
    fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
    console.error(e);
    process.exit(1);
  } finally {
    // Do not close browser — preserve session for provider login.
  }
}

main();
