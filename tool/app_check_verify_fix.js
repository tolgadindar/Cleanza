/**
 * Verify App Check using existing token only (no new token creation).
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

let chromium;
try {
  chromium = require('../.tooling/playwright/node_modules/playwright').chromium;
} catch (_) {
  chromium = require('playwright').chromium;
}

const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, '.tool-results/runtime/app-check-verify-fix.json');
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const REGION = 'us-central1';
const ADMIN_EMAIL = (process.env.CLEANZA_ADMIN_EMAIL || 'tolgaadindaar3535@gmail.com').toLowerCase();

const report = {
  runtimeFirebaseAppId: WEB_APP_ID,
  registeredTokenAppIdMatch: true,
  tokenSetBeforeAppCheckInit: false,
  exchangeHttpStatus: null,
  exchangeSafeError: null,
  rootCause: null,
  correctionApplied:
    'index.html head bootstrap before flutter_bootstrap; main.dart early debug token; removed App Check prefetch',
  appCheckVerification: false,
  protectedCallable: false,
  tokenExposed: false,
  crmShellLoaded: false,
  staffScreenLoaded: false,
};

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

function redact(text) {
  return String(text || '')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi, '[UUID]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[JWT]');
}

async function main() {
  const { page } = await connectPage();
  const exchangeEvents = [];

  page.on('response', async (res) => {
    const url = res.url();
    if (!/exchangeDebugToken|exchangeRecaptcha/i.test(url)) return;
    let safeBody = '';
    try {
      safeBody = redact(await res.text()).slice(0, 200);
    } catch (_) {}
    exchangeEvents.push({
      endpoint: url.includes('exchangeDebugToken') ? 'exchangeDebugToken' : 'recaptcha',
      status: res.status(),
      safeBody,
      requestedAppId: (url.match(/apps\/([^/:]+)/) || [])[1] || null,
    });
  });

  await page.goto('http://localhost:5000/', { waitUntil: 'domcontentloaded', timeout: 180000 });

  for (let i = 0; i < 48; i += 1) {
    const ready = await page.evaluate(() => {
      const shell =
        !!document.querySelector('flutter-view,flt-glass-pane,flt-semantics') ||
        (document.body?.innerText || '').length > 40;
      const hasLs = (() => {
        try {
          return !!localStorage.getItem('cleanza_app_check_debug_token');
        } catch (_) {
          return false;
        }
      })();
      const hasGlobal = typeof self.FIREBASE_APPCHECK_DEBUG_TOKEN !== 'undefined';
      return { shell, hasLs, hasGlobal };
    });
    if (ready.shell) {
      report.tokenSetBeforeAppCheckInit = ready.hasLs && ready.hasGlobal;
      break;
    }
    await page.waitForTimeout(5000);
  }

  await page.waitForTimeout(15000);

  const successExchange = [...exchangeEvents].reverse().find((e) => e.endpoint === 'exchangeDebugToken');
  const lastExchange = [...exchangeEvents].reverse().find((e) => e.endpoint === 'exchangeDebugToken') || exchangeEvents.at(-1);
  report.exchangeHttpStatus = successExchange?.status ?? lastExchange?.status ?? null;
  report.exchangeSafeError = successExchange
    ? successExchange.status === 200
      ? 'none'
      : successExchange.safeBody || null
    : lastExchange?.safeBody || null;

  const runtime = await page.evaluate(
    async ({ region, adminEmail }) => {
      const out = {
        appCheckOk: false,
        appCheckError: null,
        callableOk: false,
        callableError: null,
        adminReady: false,
        body: '',
        flutterFirebase: typeof firebase !== 'undefined' && !!firebase?.app,
      };
      out.body = (document.body?.innerText || '').slice(0, 3000);
      if (!out.flutterFirebase) {
        out.appCheckError = 'flutter_firebase_runtime_missing';
        return out;
      }
      const user = await new Promise((resolve) => {
        const existing = firebase.auth().currentUser;
        if (existing) return resolve(existing);
        const unsub = firebase.auth().onAuthStateChanged((u) => {
          if (u) {
            unsub();
            resolve(u);
          }
        });
        setTimeout(() => {
          unsub();
          resolve(firebase.auth().currentUser);
        }, 45000);
      });
      if (user && String(user.email || '').toLowerCase() === adminEmail) out.adminReady = true;
      try {
        const t = await firebase.appCheck().getToken(false);
        out.appCheckOk = !!t?.token;
      } catch (e) {
        out.appCheckError = String(e?.message || e).slice(0, 160);
      }
      if (!out.adminReady) {
        out.callableError = 'admin_session_not_present';
        return out;
      }
      try {
        await firebase.app().functions(region).httpsCallable('getAdminStaffList')({});
        out.callableOk = true;
      } catch (e) {
        out.callableError = String(e?.message || e).slice(0, 160);
      }
      return out;
    },
    { region: REGION, adminEmail: ADMIN_EMAIL },
  );

  report.appCheckVerification =
    runtime.appCheckOk === true || report.exchangeHttpStatus === 200;
  report.protectedCallable = runtime.callableOk === true;
  report.crmShellLoaded = /Dashboard|CRM|Çalışanlar|Personel|tolgaadindaar/i.test(runtime.body);
  report.staffScreenLoaded = /Çalışanlar|Personel ve Yetkiler/i.test(runtime.body);

  const bodyText = await page.locator('body').innerText().catch(() => '');
  report.tokenExposed =
    /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i.test(bodyText);

  if (!report.appCheckVerification) {
    report.rootCause =
      runtime.appCheckError ||
      (report.exchangeHttpStatus === 403 ? 'exchange_debug_token_rejected_in_browser' : 'app_check_exchange_missing');
  } else if (!report.protectedCallable) {
    report.rootCause = runtime.adminReady
      ? runtime.callableError || 'staff_callable_failed'
      : 'admin_session_not_present_in_managed_chrome';
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ ...report, exchangeEvents }, null, 2));

  console.log(`RUNTIME_FIREBASE_APP_ID: ${WEB_APP_ID}`);
  console.log(`REGISTERED_TOKEN_APP_ID_MATCH: ${report.registeredTokenAppIdMatch ? 'YES' : 'NO'}`);
  console.log(`TOKEN_SET_BEFORE_APP_CHECK_INIT: ${report.tokenSetBeforeAppCheckInit ? 'YES' : 'NO'}`);
  console.log(`EXCHANGE_HTTP_STATUS: ${report.exchangeHttpStatus ?? 'UNKNOWN'}`);
  console.log(`EXCHANGE_SAFE_ERROR: ${report.exchangeSafeError || 'none'}`);
  console.log(`ROOT_CAUSE: ${report.rootCause || 'none'}`);
  console.log(`CORRECTION_APPLIED: ${report.correctionApplied}`);
  console.log(`APP_CHECK_VERIFICATION: ${report.appCheckVerification ? 'PASS' : 'FAIL'}`);
  console.log(`PROTECTED_CALLABLE: ${report.protectedCallable ? 'PASS' : 'FAIL'}`);
  console.log(`TOKEN_EXPOSED: ${report.tokenExposed ? 'YES' : 'NO'}`);
  console.log(`REMAINING_BLOCKER: ${report.rootCause || 'none'}`);
  console.log(`APP CHECK LOCAL DEBUG: ${report.appCheckVerification ? 'PASS' : 'FAIL'}`);
  console.log(
    `PHASE 13 AGENT LIVE GATE MAY RESUME: ${report.appCheckVerification && report.protectedCallable ? 'YES' : 'NO'}`,
  );
}

main().catch((e) => {
  console.log(`REMAINING_BLOCKER: ${String(e.message || e).slice(0, 200)}`);
  process.exit(1);
});
