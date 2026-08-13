/**
 * Localhost App Check debug setup + Super Test customer dashboard gate.
 * Never prints debug token values.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { execFileSync, spawn } = require('child_process');

let chromium;
try {
  chromium = require('../.tooling/playwright/node_modules/playwright').chromium;
} catch (_) {
  chromium = require('playwright').chromium;
}

const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, '.tool-results/runtime');
const TOKEN_FILE = path.join(
  process.env.LOCALAPPDATA || process.env.HOME || OUT,
  'Cleanza',
  'app_check_debug.token',
);
const STORAGE_KEY = 'cleanza_app_check_debug_token';
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const PROJECT = 'cleanza-d4662';
const PROJECT_NUMBER = '257449390490';
const SETUP_PORT = 5099;
const APP_URL = 'http://localhost:5000';
const EMAIL = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const TOKEN_RE = /([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/i;

const report = {
  debugTokenRegistered: false,
  localStorageConfigured: false,
  appCheckExchangeOk: false,
  superTestAuth: false,
  customerPersona: false,
  customerHomeOk: false,
  consoleErrors: [],
  needsManualRegistration: false,
};

function readApiKey() {
  return readFirebaseWebConfig().apiKey;
}

function readFirebaseWebConfig() {
  const src = fs.readFileSync(path.join(REPO, 'lib/firebase_options.dart'), 'utf8');
  const pick = (key) => src.match(new RegExp(`${key}:\\s*'([^']+)'`))?.[1];
  return {
    apiKey: pick('apiKey'),
    authDomain: pick('authDomain'),
    projectId: pick('projectId'),
  };
}

async function signInSession() {
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  if (signIn.status !== 200) throw new Error('super_test_sign_in_failed');
  const body = JSON.parse(signIn.body);
  return {
    uid: body.localId,
    email: body.email || EMAIL,
    idToken: body.idToken,
    refreshToken: body.refreshToken,
    expiresIn: Number(body.expiresIn || 3600),
  };
}

async function injectSessionOnPage(page, session) {
  const config = readFirebaseWebConfig();
  await page.evaluate(
    async ({ config, session, storageKey }) => {
      const expirationTime = Date.now() + session.expiresIn * 1000;
      const authUser = {
        uid: session.uid,
        email: session.email,
        emailVerified: true,
        isAnonymous: false,
        providerData: [{ providerId: 'password', uid: session.email, email: session.email }],
        stsTokenManager: {
          refreshToken: session.refreshToken,
          accessToken: session.idToken,
          expirationTime,
        },
      };
      const fbaseKey = `firebase:authUser:${config.apiKey}:[DEFAULT]`;
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('firebaseLocalStorageDb');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => resolve(req.result);
      });
      await new Promise((resolve, reject) => {
        const tx = db.transaction('firebaseLocalStorage', 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.objectStore('firebaseLocalStorage').put({ fbase_key: fbaseKey, value: authUser });
      });
      if (!localStorage.getItem(storageKey)) {
        throw new Error('app_check_debug_token_missing');
      }
    },
    { config, session, storageKey: STORAGE_KEY },
  );
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForTimeout(15000);
}

async function typeIntoFlutterInput(page, locator, value) {
  await locator.click({ force: true });
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(value, { delay: 15 });
}

async function loginSuperTestCustomer(page) {
  await page.locator('flt-semantics[role="button"]').nth(0).click({ force: true, timeout: 240000 });
  await page.waitForTimeout(4000);
  await page.waitForSelector('input', { timeout: 30000 });
  const emailInput = page.locator('input[aria-label*="posta"], input[type="text"]').first();
  const passInput = page.locator('input[type="password"]').first();
  await typeIntoFlutterInput(page, emailInput, EMAIL);
  await typeIntoFlutterInput(page, passInput, PASSWORD);
  const submit = page.locator('flt-semantics[role="button"]').filter({
    hasText: /GİRİŞ YAP/i,
  });
  if ((await submit.count()) > 0) {
    await submit.first().click({ force: true });
  } else {
    await page.getByText(/GİRİŞ YAP/i).first().click({ force: true });
  }
  await page.waitForFunction(
    () => {
      const t = document.body?.innerText || '';
      if (/MÜŞTERİ GİRİŞİ|USTA GİRİŞİ|GİRİŞ YAP|E-posta adresi gerekli|Şifre gerekli/i.test(t)) {
        return false;
      }
      return /Ana Sayfa|Aktif İşim|Hangi hizmete|Merhaba,/i.test(t);
    },
    { timeout: 90000 },
  );
}

function fieldValue(fields, key) {
  const f = fields?.[key];
  if (!f) return null;
  if (f.stringValue !== undefined) return f.stringValue;
  if (f.booleanValue !== undefined) return f.booleanValue;
  return null;
}

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'GET',
        headers,
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          let body;
          try {
            body = JSON.parse(raw);
          } catch {
            body = raw;
          }
          resolve({ status: res.statusCode, body });
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

async function getUserDoc(session) {
  const res = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.idToken}` },
  );
  if (res.status >= 400) throw new Error('super_test_user_doc_read_failed');
  return res.body?.fields || {};
}

async function callCallable(session, name, data = {}) {
  const res = await postJson(
    `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
    { data },
    { Authorization: `Bearer ${session.idToken}` },
  );
  if (res.status >= 400) throw new Error(`callable_${name}_failed`);
  let parsed;
  try {
    parsed = JSON.parse(res.body);
  } catch {
    parsed = {};
  }
  return parsed.result ?? parsed;
}

async function patchCustomerPersonaCanonical(session) {
  const mask = [
    'updateMask.fieldPaths=activeTestPersona',
    'updateMask.fieldPaths=activeWorkspace',
    'updateMask.fieldPaths=updatedAt',
  ].join('&');
  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}?${mask}`,
    {
      fields: {
        activeTestPersona: { stringValue: 'customer' },
        activeWorkspace: { stringValue: 'customer' },
        updatedAt: { timestampValue: new Date().toISOString() },
      },
    },
    { Authorization: `Bearer ${session.idToken}` },
  );
}

async function resolveSuperTestCustomerPersona(session) {
  await callCallable(session, 'ensureSuperTestAccount', {}).catch(() => null);

  let fields = await getUserDoc(session);
  let runId = (fieldValue(fields, 'activeSuperTestRunId') || '').trim();
  if (!runId) {
    await callCallable(session, 'repairSuperTestRun', {}).catch(() => null);
    fields = await getUserDoc(session);
    runId = (fieldValue(fields, 'activeSuperTestRunId') || '').trim();
  }
  if (!runId) {
    const started = await callCallable(session, 'startSuperTestRun', {
      scenarioType: 'normal_job',
    }).catch(() => null);
    runId = String(started?.testRunId || '').trim();
    fields = await getUserDoc(session);
  }

  await patchCustomerPersonaCanonical(session);
  fields = await getUserDoc(session);

  const persona = fieldValue(fields, 'activeTestPersona');
  const workspace = fieldValue(fields, 'activeWorkspace');
  const strictReady =
    fieldValue(fields, 'isSuperTestAccount') === true &&
    fieldValue(fields, 'isTestAccount') === true &&
    fieldValue(fields, 'isTestData') === true &&
    persona === 'customer' &&
    workspace === 'customer' &&
    !!(fieldValue(fields, 'activeSuperTestRunId') || '').trim();

  return {
    runId: fieldValue(fields, 'activeSuperTestRunId') || runId || null,
    persona,
    workspace,
    strictReady,
  };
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
          if (res.statusCode >= 400) reject(new Error(raw.slice(0, 300)));
          else resolve(raw);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function cliBearer() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const refresh = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refresh) throw new Error('firebase_cli_auth_unavailable');
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  return (await firebaseAuth.getAccessToken(refresh, [])).access_token;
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
        res.on('end', () => resolve({ status: res.statusCode, body: raw }));
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function registerToken(token, bearer) {
  const parents = [
    `projects/${PROJECT_NUMBER}/apps/${WEB_APP_ID}`,
    `projects/${PROJECT}/apps/${WEB_APP_ID}`,
  ];
  for (const parent of parents) {
    for (const version of ['v1', 'v1beta']) {
      const res = await postJson(
        `https://firebaseappcheck.googleapis.com/${version}/${parent}/debugTokens`,
        { displayName: 'Cleanza localhost demo', token },
        { Authorization: `Bearer ${bearer}` },
      );
      if (res.status < 400) return true;
      if (/ALREADY_EXISTS|already exists/i.test(res.body || '')) return true;
    }
  }
  return false;
}

async function exchangeToken(token) {
  const apiKey = readApiKey();
  const res = await postJson(
    `https://firebaseappcheck.googleapis.com/v1/projects/${PROJECT}/apps/${WEB_APP_ID}:exchangeDebugToken?key=${apiKey}`,
    { debug_token: token },
  );
  return res.status === 200;
}

async function captureNewToken() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  let found = null;
  const handler = (msg) => {
    const text = msg.text();
    if (/app check debug token/i.test(text)) {
      const m = text.match(TOKEN_RE);
      if (m) found = m[1];
    }
  };
  page.on('console', handler);
  await page.addInitScript(() => {
    try {
      const h = location.hostname;
      if (h === 'localhost' || h === '127.0.0.1') self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    } catch (_) {}
  });
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  for (let i = 0; i < 36 && !found; i += 1) await page.waitForTimeout(5000);
  page.off('console', handler);
  await browser.close();
  return found;
}

async function loadOrCreateToken(bearer) {
  fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true });
  if (fs.existsSync(TOKEN_FILE)) {
    const existing = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    if (existing && (await exchangeToken(existing))) return existing;
  }
  const captured = await captureNewToken();
  if (!captured) {
    report.needsManualRegistration = true;
    return null;
  }
  const registered = await registerToken(captured, bearer);
  if (!registered) {
    report.needsManualRegistration = true;
    return null;
  }
  if (!(await exchangeToken(captured))) {
    report.needsManualRegistration = true;
    return null;
  }
  fs.writeFileSync(TOKEN_FILE, captured, { encoding: 'utf8', mode: 0o600 });
  report.debugTokenRegistered = true;
  return captured;
}

function startTokenServer(token, session) {
  const config = readFirebaseWebConfig();
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const pathOnly = (req.url || '').split('?')[0];
      const cors = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      };
      if (req.method === 'OPTIONS') {
        res.writeHead(204, cors);
        res.end();
        return;
      }
      if (pathOnly === '/token') {
        res.writeHead(200, {
          ...cors,
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(token);
        return;
      }
      if (pathOnly === '/session') {
        res.writeHead(200, {
          ...cors,
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(
          JSON.stringify({
            uid: session.uid,
            email: session.email,
            idToken: session.idToken,
            refreshToken: session.refreshToken,
            expiresIn: session.expiresIn,
            apiKey: config.apiKey,
          }),
        );
        return;
      }
      if (pathOnly === '/bootstrap') {
        res.writeHead(200, {
          ...cors,
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Cleanza localhost bootstrap</title></head><body><p>App Check kurulumu tamamlanıyor…</p><script>
(function () {
  location.replace('http://localhost:5000/app_check_local_setup.html');
})();</script></body></html>`);
        return;
      }
      res.writeHead(404, cors);
      res.end();
    });
    server.listen(SETUP_PORT, '127.0.0.1', () => resolve(server));
  });
}

function openCursor(url) {
  const escaped = encodeURIComponent(url);
  try {
    execFileSync('cursor', ['--open-url', `vscode://vscode.simple-browser/show?url=${escaped}`], {
      windowsHide: true,
      stdio: 'ignore',
    });
    return true;
  } catch (_) {
    return false;
  }
}

async function configureBrowserAndVerify(token) {
  const session = await signInSession();
  report.superTestAuth = true;
  const personaState = await resolveSuperTestCustomerPersona(session);
  report.personaState = {
    runId: personaState.runId,
    persona: personaState.persona,
    workspace: personaState.workspace,
    strictReady: personaState.strictReady,
  };

  const server = await startTokenServer(token, session);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err.message || err)));

  await page.goto(`${APP_URL}/app_check_local_setup.html`, {
    waitUntil: 'domcontentloaded',
    timeout: 120000,
  });
  await page.waitForURL(/localhost:5000\/?$/, { timeout: 60000 }).catch(() => null);
  await page.waitForTimeout(8000);
  report.localStorageConfigured = await page.evaluate((key) => {
    try {
      return !!localStorage.getItem(key);
    } catch (_) {
      return false;
    }
  }, STORAGE_KEY);

  await loginSuperTestCustomer(page);
  if (!/#\/customer-home/i.test(page.url())) {
    await page.goto(`${APP_URL}/#/customer-home`, {
      waitUntil: 'domcontentloaded',
      timeout: 120000,
    });
  }
  await page.waitForTimeout(10000);

  const body = await page.evaluate(() => (document.body?.innerText || '').slice(0, 2000));
  report.bodySnippet = body.slice(0, 400);
  report.finalUrl = page.url();
  report.consoleErrors = errors
    .filter((e) => !/favicon|sourcemap/i.test(e))
    .slice(0, 5)
    .map((e) => e.replace(TOKEN_RE, '[UUID]'));
  report.appCheckExchangeOk = !errors.some((e) =>
    /recaptcha-error|appCheck\/recaptcha/i.test(e),
  );

  const onCustomerHome = /#\/customer-home/i.test(page.url());
  const rolePicker = /devam etmek istediğiniz çalışma alanını seçin/i.test(body);
  report.customerPersona =
    personaState.strictReady &&
    onCustomerHome &&
    /hangi hizmete|aktif işim|merhaba|ana sayfa/i.test(body) &&
    !rolePicker;
  report.customerHomeOk =
    report.localStorageConfigured &&
    report.superTestAuth &&
    report.appCheckExchangeOk &&
    report.customerPersona &&
    onCustomerHome;

  await browser.close();

  openCursor(`http://127.0.0.1:${SETUP_PORT}/bootstrap`);
  await new Promise((r) => setTimeout(r, 12000));
  openCursor(`${APP_URL}/#/customer-home`);
  await new Promise((r) => setTimeout(r, 8000));
  server.close();
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const bearer = await cliBearer();
  const token = await loadOrCreateToken(bearer);
  if (!token) {
    fs.writeFileSync(
      path.join(OUT, 'localhost-app-check-demo.json'),
      JSON.stringify(report, null, 2),
    );
    console.log(
      JSON.stringify({
        ok: false,
        needsManualRegistration: true,
        registerAt:
          'Firebase Console → App Check → Web App (cleanza-web) → Manage debug tokens',
      }),
    );
    process.exit(2);
  }
  report.debugTokenRegistered = true;
  await configureBrowserAndVerify(token);
  fs.writeFileSync(path.join(OUT, 'localhost-app-check-demo.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.customerHomeOk, ...report }, null, 2));
  process.exit(report.customerHomeOk ? 0 : 1);
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 200) }));
  process.exit(1);
});
