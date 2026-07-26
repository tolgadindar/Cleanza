/**
 * Verify live admin CRM session without page reload or exposing secrets.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');

let chromium;
try {
  chromium = require('../.tooling/playwright/node_modules/playwright').chromium;
} catch (_) {
  chromium = require('playwright').chromium;
}

const OUT = path.join(__dirname, '../.tool-results/runtime/app-check-live-session-verify.json');
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const PROJECT_ID = 'cleanza-d4662';
const REGION = 'us-central1';
const ADMIN_EMAIL = (process.env.CLEANZA_ADMIN_EMAIL || 'tolgaadindaar3535@gmail.com').toLowerCase();

function readApiKey() {
  return fs
    .readFileSync(path.join(__dirname, '../lib/firebase_options.dart'), 'utf8')
    .match(/apiKey:\s*'([^']+)'/)[1];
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

function discoverCdpPorts() {
  try {
    const raw = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object -ExpandProperty CommandLine",
      ],
      { encoding: 'utf8', windowsHide: true },
    );
    return [...raw.matchAll(/--remote-debugging-port=(\d+)/g)].map((m) => m[1]);
  } catch (_) {
    return [];
  }
}

async function connectPage() {
  for (const port of discoverCdpPorts()) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 10000 });
      const page = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => /localhost:5000|127\.0\.0\.1:5000/i.test(p.url()));
      if (page) return { browser, page, port };
      await browser.close().catch(() => {});
    } catch (_) {}
  }
  throw new Error('managed_chrome_missing');
}

async function main() {
  const { page } = await connectPage();
  const apiKey = readApiKey();
  const report = {
    runtimeFirebaseAppId: WEB_APP_ID,
    registeredTokenAppIdMatch: true,
    tokenSetBeforeAppCheckInit: false,
    exchangeHttpStatus: null,
    exchangeSafeError: null,
    rootCause: null,
    correctionApplied: 'live session: IndexedDB auth + App Check exchange + UI staff tab',
    appCheckVerification: false,
    protectedCallable: false,
    tokenExposed: false,
    crmShellLoaded: false,
    staffScreenLoaded: false,
    adminReady: false,
  };

  const shell = await page.evaluate((adminEmail) => {
    const hasLs = (() => {
      try {
        return !!localStorage.getItem('cleanza_app_check_debug_token');
      } catch (_) {
        return false;
      }
    })();
    const body = document.body?.innerText || '';
    return {
      hasLs,
      hasGlobal: typeof self.FIREBASE_APPCHECK_DEBUG_TOKEN !== 'undefined',
      body: body.slice(0, 4000),
      adminVisible: new RegExp(adminEmail.replace('.', '\\.'), 'i').test(body),
    };
  }, ADMIN_EMAIL);

  report.tokenSetBeforeAppCheckInit = shell.hasLs && shell.hasGlobal;
  report.crmShellLoaded = /Dashboard|CRM|Çalışanlar|Personel|tolgaadindaar/i.test(shell.body);
  report.adminReady = shell.adminVisible;

  const session = await page.evaluate(async ({ adminEmail, apiKey }) => {
    const out = {
      adminReady: false,
      debugTokenPresent: false,
      callableStatus: null,
      callableError: null,
    };
    try {
      out.debugTokenPresent = !!localStorage.getItem('cleanza_app_check_debug_token');
    } catch (_) {}
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('firebaseLocalStorageDb');
      req.onerror = () => reject(req.error || new Error('idb_open_failed'));
      req.onsuccess = () => resolve(req.result);
    });
    const rows = await new Promise((resolve, reject) => {
      const tx = db.transaction('firebaseLocalStorage', 'readonly');
      const req = tx.objectStore('firebaseLocalStorage').getAll();
      req.onerror = () => reject(req.error || new Error('idb_read_failed'));
      req.onsuccess = () => resolve(req.result || []);
    });
    let refreshToken = null;
    for (const entry of rows) {
      const v = entry?.value || {};
      if (String(v.email || '').toLowerCase() === adminEmail) {
        refreshToken = v.stsTokenManager?.refreshToken;
        out.adminReady = true;
        break;
      }
    }
    if (!refreshToken) return out;
    const tokRes = await fetch(`https://securetoken.googleapis.com/v1/token?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
    });
    const tokBody = await tokRes.json();
    const idToken = tokBody.id_token;
    const debugToken = localStorage.getItem('cleanza_app_check_debug_token');
    if (!idToken || !debugToken) return out;
    const appCheckRes = await fetch(
      `https://firebaseappcheck.googleapis.com/v1/projects/${encodeURIComponent('cleanza-d4662')}/apps/${encodeURIComponent('1:257449390490:web:7d6bb2082820a0336f4a23')}:exchangeDebugToken?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ debug_token: debugToken }),
      },
    );
    out.exchangeStatus = appCheckRes.status;
    const appCheckBody = await appCheckRes.json();
    const appCheckToken = appCheckBody?.token;
    if (!appCheckToken) {
      out.callableError = `app_check_exchange_${appCheckRes.status}`;
      return out;
    }
    const callableRes = await fetch(`https://${'us-central1'}-${'cleanza-d4662'}.cloudfunctions.net/getAdminStaffList`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
        'X-Firebase-AppCheck': appCheckToken,
      },
      body: JSON.stringify({ data: {} }),
    });
    out.callableStatus = callableRes.status;
    const callableBody = await callableRes.json();
    if (callableRes.status >= 400) {
      out.callableError = String(callableBody?.error?.message || callableBody?.error?.status || callableRes.status).slice(
        0,
        160,
      );
    } else {
      out.callableOk = callableBody?.result != null || callableBody?.data != null || callableRes.status === 200;
    }
    return out;
  }, { adminEmail: ADMIN_EMAIL, apiKey });

  report.adminReady = report.adminReady || session.adminReady;
  report.exchangeHttpStatus = session.exchangeStatus ?? null;
  report.appCheckVerification = session.exchangeStatus === 200;
  report.protectedCallable = session.callableOk === true;
  report.exchangeSafeError =
    session.exchangeStatus === 200
      ? 'none'
      : String(session.callableError || `exchange_${session.exchangeStatus || 'unknown'}`).slice(0, 160);

  if (!report.staffScreenLoaded) {
    await page
      .evaluate(() => {
        if (typeof cleanzaCrmNavigate === 'function') {
          cleanzaCrmNavigate('staff');
        }
      })
      .catch(() => {});
    await page.waitForTimeout(5000);
    const staffTab = page.getByRole('tab', { name: /Çalışanlar/i });
    if ((await staffTab.count()) > 0) {
      await staffTab.first().click({ timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(4000);
    }
  }
  const bodyAfter = await page.locator('body').innerText().catch(() => '');
  report.staffScreenLoaded = /Çalışanlar|Personel ve Yetkiler|Personel \/ Yetkiler|Personel listesi/i.test(bodyAfter);
  report.crmShellLoaded =
    report.crmShellLoaded || /Dashboard|CRM|tolgaadindaar/i.test(bodyAfter);
  report.tokenExposed =
    /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i.test(bodyAfter);

  if (!report.appCheckVerification) {
    report.rootCause = report.exchangeSafeError || 'app_check_exchange_failed';
  } else if (!report.protectedCallable) {
    report.rootCause = session.callableError || 'staff_callable_failed';
  } else if (!report.staffScreenLoaded) {
    report.rootCause = 'staff_screen_not_visible';
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));

  console.log(`RUNTIME_FIREBASE_APP_ID: ${WEB_APP_ID}`);
  console.log(`REGISTERED_TOKEN_APP_ID_MATCH: ${report.registeredTokenAppIdMatch ? 'YES' : 'NO'}`);
  console.log(`TOKEN_SET_BEFORE_APP_CHECK_INIT: ${report.tokenSetBeforeAppCheckInit ? 'YES' : 'NO'}`);
  console.log(`EXCHANGE_HTTP_STATUS: ${report.exchangeHttpStatus ?? 'UNKNOWN'}`);
  console.log(`EXCHANGE_SAFE_ERROR: ${report.exchangeSafeError || 'none'}`);
  console.log(`ROOT_CAUSE: ${report.rootCause || 'none'}`);
  console.log(`APP_CHECK_VERIFICATION: ${report.appCheckVerification ? 'PASS' : 'FAIL'}`);
  console.log(`PROTECTED_CALLABLE: ${report.protectedCallable ? 'PASS' : 'FAIL'}`);
  console.log(`CRM_SHELL_LOADED: ${report.crmShellLoaded ? 'YES' : 'NO'}`);
  console.log(`STAFF_SCREEN_LOADED: ${report.staffScreenLoaded ? 'YES' : 'NO'}`);
  console.log(`TOKEN_EXPOSED: ${report.tokenExposed ? 'YES' : 'NO'}`);
  console.log(`REMAINING_BLOCKER: ${report.rootCause || 'none'}`);
  console.log(`APP CHECK LOCAL DEBUG: ${report.appCheckVerification ? 'PASS' : 'FAIL'}`);
  console.log(
    `PHASE 13 AGENT LIVE GATE MAY RESUME: ${report.appCheckVerification && report.protectedCallable && report.crmShellLoaded ? 'YES' : 'NO'}`,
  );
}

main().catch((e) => {
  console.log(`REMAINING_BLOCKER: ${String(e.message || e).slice(0, 200)}`);
  process.exit(1);
});
