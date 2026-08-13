/**
 * Inject Super Test Firebase auth session into Playwright page (no UI login).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const EMAIL = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';

function readFirebaseWebConfig() {
  const src = fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8');
  const pick = (key) => src.match(new RegExp(`${key}:\\s*'([^']+)'`))?.[1];
  return {
    apiKey: pick('apiKey'),
    authDomain: pick('authDomain'),
    projectId: pick('projectId'),
    appId: pick('appId'),
  };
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
          let parsed = raw;
          try { parsed = JSON.parse(raw); } catch (_) {}
          if (res.statusCode >= 400) reject(new Error(JSON.stringify(parsed).slice(0, 300)));
          else resolve(parsed);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function signInSuperTest(password) {
  const config = readFirebaseWebConfig();
  const body = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${config.apiKey}`,
    { email: EMAIL, password, returnSecureToken: true },
  );
  return {
    config,
    uid: body.localId,
    email: body.email || EMAIL,
    idToken: body.idToken,
    refreshToken: body.refreshToken,
    expiresIn: Number(body.expiresIn || 3600),
  };
}

async function tryBootstrapAppCheck(page, base) {
  try {
    await page.goto(`${base}/app_check_local_setup.html`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForTimeout(2000);
  } catch (_) {}
}

async function injectSuperTestSession(page, base, password) {
  const session = await signInSuperTest(password);
  await tryBootstrapAppCheck(page, base);
  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.evaluate(
    async ({ config, session }) => {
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
        tx.objectStore('firebaseLocalStorage').put({ fbase_key: fbaseKey, value: authUser }, fbaseKey);
      });
      const debug = localStorage.getItem('cleanza_app_check_debug_token');
      if (debug) {
        self.FIREBASE_APPCHECK_DEBUG_TOKEN = debug;
      }
    },
    { config: session.config, session },
  );
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(12000);
}

module.exports = { injectSuperTestSession, signInSuperTest, EMAIL };
