/**
 * Stage 1: capture localhost App Check debug token from console, register via API,
 * verify harmless callable. Never writes token to report files.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');

let chromium;
try {
  chromium = require('../../.tooling/playwright/node_modules/playwright').chromium;
} catch (_) {
  chromium = require('playwright').chromium;
}

const PROJECT_NUMBER = '257449390490';
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const REGION = 'us-central1';
const EMAIL = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const DEBUG_PORTS = (process.env.CLEANZA_CHROME_DEBUG_PORT || '58464,64579').split(',');
const OUT = path.resolve(__dirname, '../phase12-live/appcheck-stage1.json');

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

async function accessToken() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('Firebase CLI refresh token unavailable');
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  const refreshed = await firebaseAuth.getAccessToken(refreshToken, []);
  return refreshed.access_token;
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
          let parsed = raw;
          try {
            parsed = JSON.parse(raw);
          } catch (_) {}
          resolve({ status: res.statusCode, body: parsed, raw });
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function registerDebugToken(token, bearer) {
  const parents = [
    `projects/${PROJECT_NUMBER}/apps/${WEB_APP_ID}`,
    `projects/cleanza-d4662/apps/${WEB_APP_ID}`,
  ];
  let lastError = null;
  for (const parent of parents) {
    const url = `https://firebaseappcheck.googleapis.com/v1/${parent}/debugTokens`;
    const res = await postJson(
      url,
      {
        displayName: `phase12-localhost-${new Date().toISOString().slice(0, 10)}`,
        token,
      },
      { Authorization: `Bearer ${bearer}` },
    );
    if (res.status < 400) return { registered: true, alreadyExisted: false };
    const bodyText = JSON.stringify(res.body || res.raw || '');
    if (/ALREADY_EXISTS|already exists|duplicate/i.test(bodyText)) {
      return { registered: true, alreadyExisted: true };
    }
    lastError = `${res.status}:${bodyText.slice(0, 120)}`;
  }
  throw new Error(`debug token register failed:${lastError}`);
}

async function connectOrLaunch() {
  for (const port of DEBUG_PORTS) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port.trim()}`, {
        timeout: 15000,
      });
      const page =
        browser
          .contexts()
          .flatMap((c) => c.pages())
          .find((p) => p.url().includes('localhost:5000')) || browser.contexts()[0]?.pages()[0];
      if (page) return { browser, page, mode: `cdp:${port.trim()}`, closeOnDone: false };
      await browser.close().catch(() => {});
    } catch (_) {}
  }
  const browser = await chromium.launch({ headless: false, channel: 'chrome' });
  const page = await browser.newPage();
  return { browser, page, mode: 'launch', closeOnDone: true };
}

async function readPersistedFirebaseAuth(page) {
  return page.evaluate(async () => {
    const openDb = () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('firebaseLocalStorageDb');
        req.onerror = () => reject(req.error || new Error('indexedDB open failed'));
        req.onsuccess = () => resolve(req.result);
      });
    const db = await openDb();
    const rows = await new Promise((resolve, reject) => {
      const tx = db.transaction('firebaseLocalStorage', 'readonly');
      const req = tx.objectStore('firebaseLocalStorage').getAll();
      req.onerror = () => reject(req.error || new Error('indexedDB read failed'));
      req.onsuccess = () => resolve(req.result || []);
    });
    for (const row of rows) {
      const value = row?.value;
      const email = value?.email || value?.federatedId;
      const token = value?.stsTokenManager?.accessToken;
      if (email && token) return { email, token };
    }
    return null;
  });
}

async function callInBrowser(page, name, data) {
  const config = readFirebaseWebConfig();
  await loginSuperTest(page);
  return page.evaluate(
    async ({ name, data, config, region, email }) => {
      const loadScript = (src) =>
        new Promise((resolve, reject) => {
          if (document.querySelector(`script[src="${src}"]`)) return resolve();
          const s = document.createElement('script');
          s.src = src;
          s.onload = () => resolve();
          s.onerror = () => reject(new Error(`script load failed: ${src}`));
          document.head.appendChild(s);
        });
      const base = 'https://www.gstatic.com/firebasejs/10.12.5';
      await loadScript(`${base}/firebase-app-compat.js`);
      await loadScript(`${base}/firebase-auth-compat.js`);
      await loadScript(`${base}/firebase-functions-compat.js`);
      await loadScript(`${base}/firebase-app-check-compat.js`);
      if (!firebase.apps.length) firebase.initializeApp(config);
      if (
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1'
      ) {
        self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      }
      try {
        firebase.appCheck().activate(new firebase.appCheck.ReCaptchaV3Provider('localhost-debug-only'), true);
      } catch (_) {}
      const user = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('auth timeout')), 30000);
        const finish = (u) => {
          clearTimeout(timeout);
          resolve(u);
        };
        const unsub = firebase.auth().onAuthStateChanged((u) => {
          if (u && String(u.email || '').toLowerCase() === email.toLowerCase()) {
            unsub();
            finish(u);
          }
        });
        const current = firebase.auth().currentUser;
        if (current && String(current.email || '').toLowerCase() === email.toLowerCase()) {
          unsub();
          finish(current);
        }
      });
      await user.getIdToken(true);
      await firebase.appCheck().getToken(true);
      const result = await firebase.app().functions(region).httpsCallable(name)(data);
      return result.data;
    },
    { name, data, config, region: REGION, email: EMAIL },
  );
}

async function enableFlutterAccessibility(page) {
  return page.evaluate(() => {
    const el = document.querySelector(
      'flt-semantics-placeholder[aria-label="Enable accessibility"]',
    );
    if (!el) return false;
    el.click();
    return true;
  });
}

async function typeIntoFlutterInput(page, locator, value) {
  await locator.click({ force: true });
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(value, { delay: 15 });
}

async function loginSuperTest(page) {
  const body = await page.locator('body').innerText();
  if (/İşlerim|customer-home|Ödeme|Test Rolünü/i.test(body) && !/GİRİŞ YAP|MÜŞTERİ GİRİŞİ/i.test(body)) {
    return;
  }
  if (!page.url().includes('localhost:5000')) {
    await page.goto('http://localhost:5000', { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForTimeout(4000);
  }
  await enableFlutterAccessibility(page);
  if (!/#\/login/.test(page.url())) {
    await page.evaluate(() => {
      window.location.hash = '#/login';
    });
    await page.waitForTimeout(5000);
  }
  const buttons = page.locator('flt-semantics[role="button"]');
  if (await buttons.count()) {
    await buttons.nth(0).click({ force: true });
    await page.waitForTimeout(3000);
  }
  await page.waitForSelector('input', { timeout: 30000 }).catch(() => {});
  const emailInput = page.locator('input[aria-label*="posta"], input[type="text"]').first();
  const passInput = page.locator('input[type="password"]').first();
  if (await emailInput.count()) await typeIntoFlutterInput(page, emailInput, EMAIL);
  if (await passInput.count()) await typeIntoFlutterInput(page, passInput, PASSWORD);
  const submit = page.locator('flt-semantics[role="button"]').filter({ hasText: /GİRİŞ YAP/i });
  if (await submit.count()) {
    await submit.first().click({ force: true });
  } else {
    await page.getByText(/GİRİŞ YAP/i).first().click({ force: true });
  }
  await page.waitForFunction(
    () => {
      const t = document.body?.innerText || '';
      return !/MÜŞTERİ GİRİŞİ|GİRİŞ YAP|E-posta adresi gerekli|Şifre gerekli/i.test(t);
    },
    { timeout: 60000 },
  ).catch(() => {});
  await page.waitForTimeout(5000);
}

async function main() {
  const report = {
    startedAt: new Date().toISOString(),
    debugTokenSeen: false,
    debugTokenRegistered: false,
    harmlessCallableOk: false,
    pass: false,
    mode: null,
  };

  let capturedToken = null;
  const { browser, page, mode, closeOnDone } = await connectOrLaunch();
  report.mode = mode;

  page.on('console', (msg) => {
    const text = msg.text();
    const m = text.match(/app check debug token:\s*([0-9a-f-]{36})/i);
    if (m) {
      capturedToken = m[1];
      report.debugTokenSeen = true;
    }
  });

  try {
    if (!page.url().includes('localhost:5000')) {
      await page.goto('http://localhost:5000', { waitUntil: 'domcontentloaded', timeout: 180000 });
    } else {
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 180000 }).catch(() => {});
    }
    for (let i = 0; i < 24 && !capturedToken; i += 1) {
      await page.waitForTimeout(5000);
    }

    if (capturedToken) {
      try {
        const bearer = await accessToken();
        const reg = await registerDebugToken(capturedToken, bearer);
        report.debugTokenRegistered = reg.registered === true;
        report.tokenAlreadyExisted = reg.alreadyExisted === true;
      } catch (e) {
        report.debugTokenRegisterError = String(e.message || e).slice(0, 160);
      }
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 }).catch(() => {});
      await page.waitForTimeout(15000);
    } else {
      report.stopReason = 'DEBUG_TOKEN_NOT_EMITTED';
    }

    const fixturePath = path.resolve(__dirname, '../phase12-live/fixture-runner.private.json');
    const fixture = fs.existsSync(fixturePath)
      ? JSON.parse(fs.readFileSync(fixturePath, 'utf8'))
      : { jobId: 'unknown', offerId: 'unknown' };

    try {
      await callInBrowser(page, 'retrieveIyzicoPaymentStatus', {
        paymentIntentId: `iyz_${fixture.jobId}_${fixture.offerId}`,
      });
      report.harmlessCallableOk = true;
    } catch (e) {
      const msg = String(e.message || e);
      if (/not-found|NOT_FOUND/i.test(msg)) {
        report.harmlessCallableOk = true;
        report.harmlessCallableNote = 'not_found_expected';
      } else if (/UNAUTHENTICATED|app check|403/i.test(msg)) {
        report.stopReason = 'APP_CHECK_CALLABLE_UNAUTHENTICATED';
      } else {
        report.stopReason = msg.slice(0, 200);
      }
    }
  } finally {
    if (closeOnDone) await browser.close().catch(() => {});
  }

  report.pass = report.harmlessCallableOk;
  if (!report.pass && !report.stopReason) {
    report.stopReason = report.debugTokenRegistered || report.tokenAlreadyExisted
      ? 'callable_failed'
      : report.debugTokenSeen
        ? 'registration_or_callable_failed'
        : 'setup_incomplete';
  }
  report.completedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(report.pass ? 'APPCHECK_STAGE1_PASS' : `APPCHECK_STAGE1_FAIL:${report.stopReason}`);
  process.exit(report.pass ? 0 : 1);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
