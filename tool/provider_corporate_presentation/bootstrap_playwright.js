/**
 * Bootstrap Playwright page with App Check debug token + optional Super Test auth inject.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { signInSuperTest } = require('./auth_inject');

const STORAGE_KEY = 'cleanza_app_check_debug_token';
const SETUP_PORT = 5099;
const TOKEN_FILE = path.join(
  process.env.LOCALAPPDATA || process.env.HOME || '',
  'Cleanza',
  'app_check_debug.token',
);

let tokenServer = null;

function readTokenFile() {
  try {
    if (fs.existsSync(TOKEN_FILE)) {
      const t = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
      if (t) return t;
    }
  } catch (_) {}
  return null;
}

async function ensureTokenServer(token) {
  if (!token) return null;
  if (tokenServer) return tokenServer;
  return new Promise((resolve) => {
    tokenServer = http.createServer((req, res) => {
      const p = (req.url || '').split('?')[0];
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };
      if (req.method === 'OPTIONS') {
        res.writeHead(204, cors);
        res.end();
        return;
      }
      if (p === '/token') {
        res.writeHead(200, { ...cors, 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
        res.end(token);
        return;
      }
      res.writeHead(404, cors);
      res.end();
    });
    tokenServer.listen(SETUP_PORT, '127.0.0.1', () => resolve(tokenServer));
  });
}

async function bootstrapAppCheck(page, base) {
  const token = readTokenFile();
  if (!token) {
    throw new Error('App Check debug token missing — run tool/localhost_app_check_demo.js once.');
  }
  await ensureTokenServer(token);
  await page.addInitScript((key, tok) => {
    try {
      localStorage.setItem(key, tok);
      self.FIREBASE_APPCHECK_DEBUG_TOKEN = tok;
    } catch (_) {}
  }, STORAGE_KEY, token);
  await page.goto(`${base}/app_check_local_setup.html`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForURL(/localhost:5000\/?(#.*)?$/, { timeout: 90000 }).catch(() => null);
  await page.waitForTimeout(6000);
  const ok = await page.evaluate((key) => {
    try {
      return !!localStorage.getItem(key);
    } catch (_) {
      return false;
    }
  }, STORAGE_KEY);
  if (!ok) throw new Error('App Check localStorage bootstrap failed.');
  return token;
}

async function injectAuthAfterBootstrap(page, base, password) {
  const session = await signInSuperTest(password);
  const config = session.config;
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
    },
    { config, session },
  );
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(10000);
}

function closeTokenServer() {
  if (tokenServer) {
    tokenServer.close();
    tokenServer = null;
  }
}

module.exports = {
  bootstrapAppCheck,
  injectAuthAfterBootstrap,
  closeTokenServer,
  readTokenFile,
  STORAGE_KEY,
};
