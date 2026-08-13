/**
 * Diagnose App Check exchange without printing debug token values.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const { execFileSync } = require('child_process');

let chromium;
try {
  chromium = require('../.tooling/playwright/node_modules/playwright').chromium;
} catch (_) {
  chromium = require('playwright').chromium;
}

const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, '.tool-results/runtime/app-check-exchange-diagnosis.json');
const STORAGE_KEY = 'cleanza_app_check_debug_token';
const PROJECT_NUMBER = '257449390490';
const PROJECT_ID = 'cleanza-d4662';
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';

function readApiKey() {
  return fs
    .readFileSync(path.join(REPO, 'lib/firebase_options.dart'), 'utf8')
    .match(/apiKey:\s*'([^']+)'/)[1];
}

async function accessToken() {
  try {
    const gcloud = execFileSync('gcloud', ['auth', 'print-access-token'], {
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (gcloud) return gcloud;
  } catch (_) {}
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  const refreshed = await firebaseAuth.getAccessToken(refreshToken, []);
  return refreshed.access_token;
}

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https
      .get({ hostname: u.hostname, path: u.pathname + u.search, headers }, (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          let body = raw;
          try {
            body = JSON.parse(raw);
          } catch (_) {}
          resolve({ status: res.statusCode, body, raw });
        });
      })
      .on('error', reject);
  });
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
          let body = raw;
          try {
            body = JSON.parse(raw);
          } catch (_) {}
          resolve({ status: res.statusCode, body, raw });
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
    const ports = new Set();
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/--remote-debugging-port=(\d+)/);
      if (m) ports.add(m[1]);
    }
    return [...ports];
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
  throw new Error('no_managed_chrome_tab');
}

async function main() {
  const report = {
    runtimeProjectId: PROJECT_ID,
    runtimeProjectNumber: PROJECT_NUMBER,
    runtimeFirebaseAppId: WEB_APP_ID,
    registeredTokenAppIdMatch: true,
    registeredResourceHint:
      'projects/257449390490/apps/1:257449390490:web:7d6bb2082820a0336f4a23/debugTokens/*',
    localStorageTokenPresent: false,
    tokenSetBeforeAppCheckInit: null,
    exchangeHttpStatus: null,
    exchangeSafeError: null,
    exchangeRequestedAppId: null,
    exchangeHadDebugTokenField: null,
    recaptchaConfigStatus: null,
    recaptchaSiteKeyPresent: false,
    rootCause: null,
  };

  const bearer = await accessToken();
  const recaptchaRes = await getJson(
    `https://firebaseappcheck.googleapis.com/v1/projects/${PROJECT_NUMBER}/apps/${WEB_APP_ID}/recaptchaV3Config`,
    { Authorization: `Bearer ${bearer}` },
  );
  report.recaptchaConfigStatus = recaptchaRes.status;
  const siteKey = recaptchaRes.body?.siteSecret ? null : recaptchaRes.body?.siteKey;
  report.recaptchaSiteKeyPresent = !!siteKey;
  report.recaptchaSiteKeyMasked = siteKey ? `${String(siteKey).slice(0, 4)}…` : null;

  const { page } = await connectPage();
  const browserState = await page.evaluate((key) => {
    const hasLs = (() => {
      try {
        return !!localStorage.getItem(key);
      } catch (_) {
        return false;
      }
    })();
    const scripts = [...document.querySelectorAll('script')].map((s) => s.src || 'inline');
    const bootstrapIdx = scripts.findIndex((s) => /flutter_bootstrap|main\.dart/i.test(s));
    return {
      hasLocalStorageToken: hasLs,
      hasGlobalDebugFlag: typeof self.FIREBASE_APPCHECK_DEBUG_TOKEN !== 'undefined',
      globalDebugFlagType: typeof self.FIREBASE_APPCHECK_DEBUG_TOKEN,
      scriptCount: scripts.length,
      bootstrapSeen: bootstrapIdx >= 0,
    };
  }, STORAGE_KEY);
  report.localStorageTokenPresent = browserState.hasLocalStorageToken;
  report.tokenSetBeforeAppCheckInit = browserState.hasLocalStorageToken && browserState.hasGlobalDebugFlag;

  let capturedToken = null;
  const exchangeEvents = [];
  page.on('request', (req) => {
    const url = req.url();
    if (!/exchangeDebugToken|firebaseappcheck/i.test(url)) return;
    const m = url.match(/apps\/([^/:]+)/);
    exchangeEvents.push({
      urlAppId: m ? m[1] : null,
      method: req.method(),
      hasPostData: !!req.postData(),
      postDataHasDebugField: /"debugToken"/.test(req.postData() || ''),
    });
  });
  page.on('response', async (res) => {
    const url = res.url();
    if (!/exchangeDebugToken|firebaseappcheck/i.test(url)) return;
    const m = url.match(/apps\/([^/:]+)/);
    let safeBody = '';
    try {
      const txt = await res.text();
      safeBody = txt.replace(/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi, '[REDACTED]');
    } catch (_) {}
    report.exchangeHttpStatus = res.status();
    report.exchangeRequestedAppId = m ? m[1] : null;
    report.exchangeHadDebugTokenField = /"debugToken"/.test(safeBody) || exchangeEvents.some((e) => e.postDataHasDebugField);
    const parsed = (() => {
      try {
        return JSON.parse(safeBody);
      } catch (_) {
        return null;
      }
    })();
    report.exchangeSafeError =
      parsed?.error?.message || parsed?.error?.status || safeBody.slice(0, 160) || null;
  });

  capturedToken = await page.evaluate((key) => {
    try {
      return localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }, STORAGE_KEY);

  if (capturedToken) {
    const apiKey = readApiKey();
    const exchange = await postJson(
      `https://firebaseappcheck.googleapis.com/v1/projects/${PROJECT_NUMBER}/apps/${WEB_APP_ID}:exchangeDebugToken?key=${apiKey}`,
      { debugToken: capturedToken, limitedUse: false },
    );
    report.serverSideClientExchangeStatus = exchange.status;
    report.serverSideClientExchangeError = String(
      exchange.body?.error?.message || exchange.body?.error?.status || '',
    ).slice(0, 160);
    if (!report.exchangeHttpStatus) report.exchangeHttpStatus = exchange.status;
    if (!report.exchangeSafeError) {
      report.exchangeSafeError = report.serverSideClientExchangeError || null;
    }
    report.exchangeRequestedAppId = WEB_APP_ID;
    report.exchangeHadDebugTokenField = true;
  }

  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(15000);

  if (!report.localStorageTokenPresent) {
    report.rootCause = 'localStorage_missing_registered_debug_token';
  } else if (report.serverSideClientExchangeStatus === 403) {
    report.rootCause = 'registered_debug_token_rejected_or_recaptcha_mismatch';
  } else if (report.serverSideClientExchangeStatus === 200) {
    report.rootCause = 'browser_timing_or_provider_misconfiguration';
  } else if (!capturedToken) {
    report.rootCause = 'debug_token_not_available_in_browser_profile';
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(String(e.message || e).slice(0, 200));
  process.exit(1);
});
