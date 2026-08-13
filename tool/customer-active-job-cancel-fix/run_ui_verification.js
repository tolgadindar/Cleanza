/**
 * Live UI verification for cancelled active-job pointer cleanup.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

process.env.PLAYWRIGHT_BROWSERS_PATH = path.resolve(__dirname, '../../.tooling/playwright/browsers');

const TOKEN_FILE = path.join(
  process.env.LOCALAPPDATA || process.env.HOME || '',
  'Cleanza',
  'app_check_debug.token',
);

const { ensureSuperTestLogin, readUiText, waitForFlutter } = require('../provider_corporate_presentation/lib');

let chromium;
try {
  chromium = require('../../.tooling/playwright/node_modules/playwright').chromium;
} catch (_) {
  chromium = require('playwright').chromium;
}

const OUT = path.resolve(__dirname, '../../.tool-results/customer-active-job-cancel-fix');
const BASE = process.env.CLEANZA_BASE_URL || 'http://localhost:5000';
const JOB_ID = 'elaFRj6IqpzfMFNkAdI0';
const EMAIL = 'customer.test@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_TEST_PASSWORD || 'CleanzaTest123!';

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
          try {
            parsed = JSON.parse(raw);
          } catch (_) {}
          if (res.statusCode >= 400) reject(new Error(JSON.stringify(parsed).slice(0, 500)));
          else resolve(parsed);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function signInCustomer() {
  const config = readFirebaseWebConfig();
  const body = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${config.apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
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

async function injectCustomerSession(page, session) {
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
    { config: session.config, session },
  );
}

async function pageText(page) {
  return page.evaluate(() => document.body?.innerText || '');
}

async function clickByText(page, text) {
  return page.getByText(text, { exact: false }).first().click({ timeout: 15000 });
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const consoleErrors = [];
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage();

  page.on('console', (msg) => {
    const text = msg.text();
    if (
      msg.type() === 'error' ||
      /permission-denied|HttpsError|callable|App Check|recaptchaKey undefined|initializeRecaptchaConfig failed/i.test(
        text,
      )
    ) {
      consoleErrors.push({ type: msg.type(), text });
    }
  });

  let appCheckToken = null;
  try {
    if (fs.existsSync(TOKEN_FILE)) appCheckToken = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
  } catch (_) {}
  if (appCheckToken) {
    await page.addInitScript((key, tok) => {
      try {
        localStorage.setItem(key, tok);
        self.FIREBASE_APPCHECK_DEBUG_TOKEN = tok;
      } catch (_) {}
    }, 'cleanza_app_check_debug_token', appCheckToken);
  }

  await page.goto(`${BASE}/app_check_local_setup.html`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(3000);
  await ensureSuperTestLogin(page, BASE, EMAIL, PASSWORD);
  await page.reload({ waitUntil: 'networkidle', timeout: 120000 });
  await waitForFlutter(page, 10000);

  let text = await readUiText(page);
  const loggedIn = /Merhaba|Ana Sayfa|Aktif İşim|Hangi hizmete/i.test(text);
  let activeTabOpened = false;
  try {
    await clickByText(page, 'Aktif İşim');
    activeTabOpened = true;
    await page.waitForTimeout(8000);
  } catch (_) {}

  text = await pageText(page);
  const activeShowsOrchestration =
    /Yapmanız Gereken:\s*Bekleyin/i.test(text) &&
    /Musluk \/ Batarya/i.test(text);
  const activeShowsEmptyOrHistory =
    /aktif işiniz yok|İş Geçmişine Dön|iptal edildi|İptal Edildi|geçmiş/i.test(text) ||
    (!/Yapmanız Gereken:\s*Bekleyin/i.test(text) && !activeShowsOrchestration);

  await page.screenshot({ path: path.join(OUT, 'ui-active-tab.png'), fullPage: true });

  // Open Geçmiş / history
  let historyOpened = false;
  try {
    await clickByText(page, 'Geçmiş');
    historyOpened = true;
    await page.waitForTimeout(6000);
  } catch (_) {
    try {
      await clickByText(page, 'İş Geçmişi');
      historyOpened = true;
      await page.waitForTimeout(6000);
    } catch (_) {}
  }

  text = await pageText(page);
  const visibleInHistory =
    /İptal Edildi/i.test(text) &&
    (/Musluk|Batarya/i.test(text) || text.includes(JOB_ID.slice(0, 8)));

  await page.screenshot({ path: path.join(OUT, 'ui-history-tab.png'), fullPage: true });

  // Hard refresh persistence
  await page.reload({ waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(10000);
  try {
    await clickByText(page, 'Aktif İşim');
    await page.waitForTimeout(6000);
  } catch (_) {}
  const afterRefreshText = await pageText(page);
  const refreshPersistence =
    !/Yapmanız Gereken:\s*Bekleyin/i.test(afterRefreshText) ||
    /aktif işiniz yok|İş Geçmişine Dön/i.test(afterRefreshText);

  // New request entry
  let newRequestAllowed = false;
  try {
    await clickByText(page, 'Ana Sayfa');
    await page.waitForTimeout(4000);
    const homeText = await pageText(page);
    newRequestAllowed =
      /Hangi hizmete|Hizmet seç|kategori/i.test(homeText) &&
      !/aktif işiniz var|aktif bir iş/i.test(homeText);
  } catch (_) {}

  await page.screenshot({ path: path.join(OUT, 'ui-after-refresh.png'), fullPage: true });
  await browser.close();

  const result = {
    at: new Date().toISOString(),
    base: BASE,
    jobId: JOB_ID,
    loggedIn,
    activeTabOpened,
    activeShowsOrchestration,
    activeShowsEmptyOrHistory,
    removedFromActive: !activeShowsOrchestration,
    historyOpened,
    visibleInHistory,
    refreshPersistence,
    newRequestAllowed,
    consoleErrors,
    pass:
      loggedIn &&
      activeTabOpened &&
      !activeShowsOrchestration &&
      visibleInHistory &&
      refreshPersistence &&
      newRequestAllowed &&
      consoleErrors.length === 0,
  };

  fs.writeFileSync(path.join(OUT, 'ui-verification.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.pass ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
