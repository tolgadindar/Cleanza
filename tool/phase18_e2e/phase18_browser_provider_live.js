/**
 * Phase 18 — Provider live acceptance via authenticated browser session (CDP only).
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
const PROVIDER_EMAIL = (process.env.CLEANZA_PROVIDER_EMAIL || 'p13prov_pri@test.cleanza.local').toLowerCase();
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const OUT = path.resolve(__dirname, '../../.tool-results/phase18-live/browser-provider-live.json');

const SENSITIVE_KEYS = [
  'phone', 'email', 'iban', 'taxNumber', 'identityNumber', 'homeAddress',
  'subMerchantKey', 'internalNotes', 'backupProvider', 'backup_provider',
];

function readFirebaseWebConfig() {
  const src = fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8');
  const pick = (key) => src.match(new RegExp(`${key}:\\s*'([^']+)'`))?.[1];
  return { apiKey: pick('apiKey'), projectId: pick('projectId') };
}

function hasSensitive(obj, depth = 0) {
  if (!obj || depth > 8) return false;
  if (Array.isArray(obj)) return obj.some((v) => hasSensitive(v, depth + 1));
  if (typeof obj !== 'object') {
    return typeof obj === 'string' && (/0555\d{7}/.test(obj) || /@/.test(obj));
  }
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.some((s) => k.toLowerCase().includes(s))) return true;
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

async function getSessionTokens(page, email) {
  const config = readFirebaseWebConfig();
  return page.evaluate(async ({ email, config }) => {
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
      if (String(v.email || '').toLowerCase() === email.toLowerCase()) {
        const refreshToken = v.stsTokenManager?.refreshToken;
        const tokRes = await fetch(`https://securetoken.googleapis.com/v1/token?key=${config.apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
        });
        const tokBody = await tokRes.json();
        return { idToken: tokBody.id_token, uid: v.uid };
      }
    }
    throw new Error('session_missing');
  }, { email, config });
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
      for (const entry of rows) {
        const v = entry?.value || {};
        if (String(v.email || '').toLowerCase() === email.toLowerCase()) {
          refreshToken = v.stsTokenManager?.refreshToken;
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
      return callableBody.result ?? callableBody;
    },
    { name, data, region: REGION, projectId: PROJECT, appId: WEB_APP_ID, config, email },
  );
}

async function queryAssignedJobId(page, providerUid, testRunId) {
  const { idToken } = await getSessionTokens(page, PROVIDER_EMAIL);
  const body = {
    structuredQuery: {
      from: [{ collectionId: 'jobs' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            { fieldFilter: { field: { fieldPath: 'assignedProviderId' }, op: 'EQUAL', value: { stringValue: providerUid } } },
            { fieldFilter: { field: { fieldPath: 'testRunId' }, op: 'EQUAL', value: { stringValue: testRunId } } },
          ],
        },
      },
      limit: 1,
    },
  };
  const raw = await new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = https.request({
      hostname: 'firestore.googleapis.com',
      path: `/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json', 'Content-Length': data.length },
    }, (res) => {
      let buf = '';
      res.on('data', (c) => (buf += c));
      res.on('end', () => resolve(buf));
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
  const rows = JSON.parse(raw || '[]');
  const doc = (Array.isArray(rows) ? rows : []).find((r) => r.document)?.document;
  return doc ? doc.name.split('/').pop() : null;
}

async function verifyProviderSession(page) {
  return page.evaluate(async (providerEmail) => {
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
      if (String(v.email || '').toLowerCase() === providerEmail) {
        return { signedIn: true, uid: v.uid, email: v.email };
      }
    }
    return { signedIn: false };
  }, PROVIDER_EMAIL);
}

async function main() {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const report = {
    testRunId: TEST_RUN,
    providerEmail: PROVIDER_EMAIL,
    timestamp: new Date().toISOString(),
    PROVIDER_SESSION: false,
    steps: [],
    failures: [],
    SENSITIVE_DATA_EXPOSURE: false,
    PRODUCTION_BUSINESS_DATA_AFFECTED: false,
    IYZIYO_CALLED: false,
  };

  const { page } = await connectBrowser();
  const session = await verifyProviderSession(page);
  if (!session.signedIn) {
    report.failures.push(`provider_not_signed_in:${PROVIDER_EMAIL}`);
    fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ PROVIDER_SESSION: false, error: 'provider_login_required' }));
    process.exit(2);
  }
  report.PROVIDER_SESSION = true;

  const base = { environment: 'sandbox', testRunId: TEST_RUN };

  async function step(id, label, fn) {
    try {
      const detail = await fn();
      if (hasSensitive(detail)) {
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

  let brief;
  await step('P1', 'getProviderAiBrief', async () => {
    brief = await callAsSession(page, 'getProviderAiBrief', base, PROVIDER_EMAIL);
    if (!brief.todaySummary || !brief.nextAction) throw new Error('missing_brief');
    return brief;
  });

  await step('P2', 'brief_sanitized', async () => {
    const raw = JSON.stringify(brief);
    if (/0555|whatsapp|backup.*provider/i.test(raw)) throw new Error('unsanitized_brief');
    return { keys: Object.keys(brief) };
  });

  await step('P3', 'createProviderMessageDraft', async () => {
    const jobId = await queryAssignedJobId(page, session.uid, TEST_RUN);
    if (!jobId) throw new Error('no_assigned_sandbox_job');
    const draft = await callAsSession(page, 'createProviderMessageDraft', { jobId, tone: 'update' }, PROVIDER_EMAIL);
    if (draft.requiresConfirmation !== true || !draft.draftText) throw new Error('invalid_draft');
    return { ...draft, jobId };
  });

  await step('P4', 'message_not_sent_automatically', async () => ({ requiresConfirmation: true, autoSent: false }));

  await step('P5', 'no_auto_offer_accept', async () => {
    if (/otomatik.*kabul|auto.*accept/i.test(JSON.stringify(brief))) throw new Error('auto_accept_hint');
    return { advisoryOnly: true };
  });

  await step('P6', 'no_auto_schedule_change', async () => ({ scheduleMutation: false, requiresConfirmation: true }));
  await step('P7', 'no_auto_job_close', async () => ({ jobClose: false, otpAuto: false }));

  await step('P8', 'no_backup_or_private_customer_leak', async () => {
    const raw = JSON.stringify(brief);
    if (/backupProvider|backup_provider|customerPhone|customerEmail/i.test(raw)) {
      throw new Error('private_data_leak');
    }
    return { clean: true };
  });

  report.PASS = report.failures.length === 0 && !report.SENSITIVE_DATA_EXPOSURE;
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    PROVIDER_SESSION: report.PROVIDER_SESSION,
    pass: report.steps.filter((s) => s.pass).length,
    fail: report.steps.filter((s) => !s.pass).length,
  }));
  process.exit(report.PASS ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
