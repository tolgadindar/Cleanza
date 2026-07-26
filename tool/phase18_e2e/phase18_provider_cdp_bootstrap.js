/**
 * Bootstrap provider auth into CDP-attached Chrome (localhost:5000) for Phase 18 live harness.
 * Never writes password to disk or stdout.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const PROVIDER_EMAIL = (process.env.CLEANZA_PROVIDER_EMAIL || 'p13prov_pri@test.cleanza.local').toLowerCase();
const PROVIDER_UID = 'p13prov_pri';
const STORAGE_KEY = 'cleanza_app_check_debug_token';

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

function postJson(hostname, urlPath, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = https.request(
      { hostname, path: urlPath, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...headers } },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          let parsed;
          try { parsed = JSON.parse(raw || '{}'); } catch { parsed = { raw }; }
          resolve({ status: res.statusCode, body: parsed });
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function firebaseCliAccessToken() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], { encoding: 'utf8', windowsHide: true });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  return (await firebaseAuth.getAccessToken(refreshToken, [])).access_token;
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
  throw new Error('no_cdp_cleanza_browser');
}

async function ensureProviderPassword(token) {
  const password = process.env.CLEANZA_PROVIDER_PASSWORD
    || `P18_${crypto.randomBytes(14).toString('base64url')}!aZ`;
  const update = await postJson(
    'identitytoolkit.googleapis.com',
    `/v1/projects/${PROJECT}/accounts:update`,
    { localId: PROVIDER_UID, email: PROVIDER_EMAIL, password, emailVerified: true, disabled: false, returnSecureToken: false },
    { Authorization: `Bearer ${token}` },
  );
  if (update.status >= 400) throw new Error(`password_update_failed:${update.body?.error?.message || update.status}`);
  const config = readFirebaseWebConfig();
  const signIn = await postJson(
    'www.googleapis.com',
    `/identitytoolkit/v3/relyingparty/verifyPassword?key=${config.apiKey}`,
    { email: PROVIDER_EMAIL, password, returnSecureToken: true },
  );
  if (!(signIn.status === 200 && signIn.body?.localId === PROVIDER_UID)) {
    throw new Error('password_verify_failed');
  }
  return {
    password,
    idToken: signIn.body.idToken,
    refreshToken: signIn.body.refreshToken,
    expiresIn: Number(signIn.body.expiresIn || 3600),
    email: signIn.body.email || PROVIDER_EMAIL,
    uid: signIn.body.localId,
  };
}

async function injectSessionOnPage(page, session) {
  const config = readFirebaseWebConfig();
  if (!/localhost:5000|127\.0\.0\.1:5000/i.test(page.url())) {
    await page.goto('http://localhost:5000/', { waitUntil: 'domcontentloaded', timeout: 180000 });
  }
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
        req.onupgradeneeded = () => {
          const database = req.result;
          if (!database.objectStoreNames.contains('firebaseLocalStorage')) {
            database.createObjectStore('firebaseLocalStorage');
          }
        };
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
  for (let i = 0; i < 24; i += 1) {
    const ok = await page.evaluate(async (providerEmail) => {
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
    if (ok.signedIn) return ok;
    await page.waitForTimeout(2500);
  }
  throw new Error('indexeddb_session_missing');
}

async function signInOnPage(page, session) {
  return injectSessionOnPage(page, session);
}

async function main() {
  const cliToken = await firebaseCliAccessToken();
  const authSession = await ensureProviderPassword(cliToken);
  const { browser, page, port } = await connectBrowser();
  try {
    const session = await signInOnPage(page, authSession);
    console.log(JSON.stringify({
      ok: true,
      cdpPort: port,
      providerEmail: session.email,
      uid: session.uid,
      passwordWrittenToDisk: false,
    }));
  } finally {
    // Keep browser open for harness.
  }
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: String(e.message || e) }));
  process.exit(1);
});
