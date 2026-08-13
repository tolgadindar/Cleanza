/**
 * Open standard provider login in browser and verify provider-home route.
 * Does not print passwords.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

let chromium;
try {
  chromium = require('../../.tooling/playwright/node_modules/playwright').chromium;
} catch (_) {
  chromium = require('playwright').chromium;
}

const REPO = path.resolve(__dirname, '../..');
const OUT = path.join(REPO, '.tool-results/manual-flow-testing/provider-login-review.json');
const BASE = 'http://localhost:5000';
const EMAIL = 'provider.test@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_TEST_PASSWORD || 'CleanzaTest123!';

function readApiKey() {
  const src = fs.readFileSync(path.join(REPO, 'lib/firebase_options.dart'), 'utf8');
  return src.match(/apiKey:\s*'([^']+)'/)[1];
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
  const signIn = await new Promise((resolve, reject) => {
    const apiKey = readApiKey();
    const body = JSON.stringify({ email: EMAIL, password: PASSWORD, returnSecureToken: true });
    const req = https.request(
      {
        hostname: 'identitytoolkit.googleapis.com',
        path: `/v1/accounts:signInWithPassword?key=${apiKey}`,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          if (res.statusCode >= 400) return reject(new Error('sign_in_failed'));
          resolve(JSON.parse(raw));
        });
      },
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
  return {
    uid: signIn.localId,
    email: signIn.email || EMAIL,
    idToken: signIn.idToken,
    refreshToken: signIn.refreshToken,
    expiresIn: Number(signIn.expiresIn || 3600),
  };
}

async function injectSession(page, session) {
  const config = readFirebaseWebConfig();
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
        req.onsuccess = () => resolve(req.result);
      });
      await new Promise((resolve, reject) => {
        const tx = db.transaction('firebaseLocalStorage', 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.objectStore('firebaseLocalStorage').put({ fbase_key: fbaseKey, value: authUser });
      });
    },
    { config, session },
  );
}

async function typeIntoFlutterInput(page, locator, value) {
  await locator.click({ force: true });
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(value, { delay: 15 });
}

async function loginProvider(page) {
  await page.locator('flt-semantics[role="button"]').nth(1).click({ force: true }).catch(async () => {
    await page.getByText(/USTA GİRİŞİ|Usta Girişi/i).first().click({ force: true });
  });
  await page.waitForTimeout(4000);
  await page.waitForSelector('input', { timeout: 30000 });
  const emailInput = page.locator('input[aria-label*="posta"], input[type="text"]').first();
  const passInput = page.locator('input[type="password"]').first();
  await typeIntoFlutterInput(page, emailInput, EMAIL);
  await typeIntoFlutterInput(page, passInput, PASSWORD);
  const submit = page.locator('flt-semantics[role="button"]').filter({ hasText: /GİRİŞ YAP/i });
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
      return /İlanlar|Ana Sayfa|Teklif|Usta|provider-home/i.test(t) || location.hash.includes('provider-home');
    },
    { timeout: 90000 },
  );
}

async function main() {
  const report = {
    appUrl: `${BASE}/#/provider-home`,
    email: EMAIL,
    routeVerified: false,
    providerHome: false,
    screenshot: null,
    at: new Date().toISOString(),
  };

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${BASE}/#/login`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(8000);
  await loginProvider(page);
  if (!page.url().includes('provider-home')) {
    await page.goto(`${BASE}/#/provider-home`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForTimeout(8000);
  }

  const href = page.url();
  report.routeVerified = href.includes('provider-home');
  const bodyText = await page.evaluate(() => document.body?.innerText || '');
  report.providerHome =
    report.routeVerified &&
    /İlanlar|Usta|provider|Ana Sayfa|Teklif/i.test(bodyText) &&
    !/GİRİŞ YAP|E-posta adresi gerekli/i.test(bodyText);

  const shot = path.join(REPO, '.tool-results/manual-flow-testing/provider-home-review.png');
  await page.screenshot({ path: shot, fullPage: true });
  report.screenshot = shot;

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.providerHome, route: href, screenshot: shot }, null, 2));
  await browser.close();
  if (!report.providerHome) process.exit(2);
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: String(e.message || e) }));
  process.exit(1);
});
