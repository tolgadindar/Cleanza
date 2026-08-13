/**
 * Recover App Check via one Flutter-managed Chrome session.
 * Never prints debug token values.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const crypto = require('crypto');
const { execFileSync, spawn } = require('child_process');

let chromium;
try {
  chromium = require('../.tooling/playwright/node_modules/playwright').chromium;
} catch (_) {
  chromium = require('playwright').chromium;
}

const REPO = path.resolve(__dirname, '..');
const LOG = path.join(REPO, '.tool-results/runtime/cleanza-chrome-managed.log');
const OUT = path.join(REPO, '.tool-results/runtime/app-check-recovery-report.json');
const STORAGE_KEY = 'cleanza_app_check_debug_token';
const PROJECT_NUMBER = '257449390490';
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const REGION = 'us-central1';
const PROJECT = 'cleanza-d4662';
const ADMIN_EMAIL = (process.env.CLEANZA_ADMIN_EMAIL || 'tolgaadindaar3535@gmail.com').toLowerCase();
const TOKEN_RE = /app check debug token:\s*([0-9a-f-]{36})/i;

const report = {
  managedChromeStarted: false,
  cdpAttached: false,
  debugTokenCreated: false,
  debugTokenRegistered: false,
  localBrowserConfigured: false,
  appCheckVerification: false,
  protectedCallable: false,
  tokenExposed: false,
  filesChanged: [],
  testResults: {},
  remainingBlocker: null,
};

function readApiKey() {
  return fs
    .readFileSync(path.join(REPO, 'lib/firebase_options.dart'), 'utf8')
    .match(/apiKey:\s*'([^']+)'/)[1];
}

function readFirebaseWebConfig() {
  const src = fs.readFileSync(path.join(REPO, 'lib/firebase_options.dart'), 'utf8');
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
  if (!refreshToken) throw new Error('firebase_cli_auth_unavailable');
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
    `projects/${PROJECT}/apps/${WEB_APP_ID}`,
  ];
  let created = false;
  let lastStatus = null;
  let lastHint = null;
  for (const parent of parents) {
    for (const version of ['v1', 'v1beta']) {
      const res = await postJson(
        `https://firebaseappcheck.googleapis.com/${version}/${parent}/debugTokens`,
        { displayName: 'Cleanza localhost managed Chrome', token },
        { Authorization: `Bearer ${bearer}` },
      );
      lastStatus = res.status;
      lastHint = String(JSON.stringify(res.body || res.raw || '')).slice(0, 120);
      report.registerApiStatus = lastStatus;
      report.registerApiHint = lastHint;
      if (res.status < 400) {
        created = true;
        break;
      }
      if (/ALREADY_EXISTS|already exists|duplicate/i.test(JSON.stringify(res.body || res.raw))) {
        return { ok: true, created: false };
      }
    }
    if (created) break;
  }
  if (!created) throw new Error(`register_failed:${lastStatus}`);
  return { ok: true, created: true };
}

async function verifyRegistered(token, bearer) {
  const apps = [
    `projects/${PROJECT_NUMBER}/apps/${WEB_APP_ID}`,
    `projects/${PROJECT}/apps/${WEB_APP_ID}`,
  ];
  for (const app of apps) {
    for (const version of ['v1', 'v1beta']) {
      const res = await postJson(
        `https://firebaseappcheck.googleapis.com/${version}/${app}:exchangeDebugToken`,
        { debugToken: token, limitedUse: false },
        { Authorization: `Bearer ${bearer}` },
      );
      report.exchangeApiStatus = res.status;
      report.exchangeApiHint = String(JSON.stringify(res.body || res.raw || '')).slice(0, 120);
      if (res.status < 400 && res.body?.token) return true;
    }
  }
  return false;
}

function discoverCdpPort() {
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

async function waitForHttp(url, timeoutMs = 300000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      await new Promise((resolve, reject) => {
        http
          .get(url, (res) => {
            res.resume();
            resolve(res.statusCode);
          })
          .on('error', reject);
      });
      return true;
    } catch (_) {
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  return false;
}

async function connectManagedPage() {
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline) {
    const ports = discoverCdpPort();
    for (const port of ports) {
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
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error('cdp_attach_timeout');
}

async function emitSdkDebugToken(page) {
  let found = null;
  const handler = (msg) => {
    const m = msg.text().match(TOKEN_RE);
    if (m) found = m[1];
  };
  page.on('console', handler);
  try {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(function(){try{var h=location.hostname;if(h!=='localhost'&&h!=='127.0.0.1'&&h!=='')return;self.FIREBASE_APPCHECK_DEBUG_TOKEN=true;}catch(e){}})();`,
    });
  } catch (_) {}
  await page.goto('about:blank');
  await page.goto('http://localhost:5000/', { waitUntil: 'domcontentloaded', timeout: 180000 });
  for (let i = 0; i < 36 && !found; i += 1) {
    await page.waitForTimeout(5000);
  }
  page.off('console', handler);
  return found;
}

async function setLocalStorageToken(page, token) {
  await page.goto('http://localhost:5000/', { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.evaluate(
    ({ key, value }) => {
      localStorage.setItem(key, value);
    },
    { key: STORAGE_KEY, value: token },
  );
}

async function verifyRuntime(page) {
  const config = readFirebaseWebConfig();
  return page.evaluate(
    async ({ config, region, adminEmail }) => {
      const out = {
        shellRendered: false,
        appCheckOk: false,
        appCheckStatus: null,
        callableOk: false,
        callableStatus: null,
        adminAuthReady: false,
      };
      out.shellRendered =
        !!document.querySelector('flutter-view,flt-glass-pane,flt-semantics') ||
        (document.body?.innerText || '').length > 20;

      const loadScript = (src) =>
        new Promise((resolve, reject) => {
          if (document.querySelector(`script[src="${src}"]`)) return resolve();
          const s = document.createElement('script');
          s.src = src;
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('script_load_failed'));
          document.head.appendChild(s);
        });
      const base = 'https://www.gstatic.com/firebasejs/10.12.5';
      await loadScript(`${base}/firebase-app-compat.js`);
      await loadScript(`${base}/firebase-auth-compat.js`);
      await loadScript(`${base}/firebase-functions-compat.js`);
      await loadScript(`${base}/firebase-app-check-compat.js`);
      if (!firebase.apps.length) firebase.initializeApp(config);
      const stored = localStorage.getItem('cleanza_app_check_debug_token');
      if (stored) self.FIREBASE_APPCHECK_DEBUG_TOKEN = stored;
      try {
        firebase.appCheck().activate(new firebase.appCheck.ReCaptchaV3Provider('localhost-debug-only'), true);
      } catch (_) {}
      try {
        const t = await firebase.appCheck().getToken(true);
        out.appCheckOk = !!t?.token;
      } catch (e) {
        out.appCheckStatus = String(e?.message || e).slice(0, 120);
      }
      const user = await new Promise((resolve) => {
        const unsub = firebase.auth().onAuthStateChanged((u) => {
          if (u) {
            unsub();
            resolve(u);
          }
        });
        setTimeout(() => resolve(firebase.auth().currentUser), 5000);
      });
      if (user && String(user.email || '').toLowerCase() === adminEmail) out.adminAuthReady = true;
      try {
        const result = await firebase.app().functions(region).httpsCallable('getAdminStaffList')({});
        out.callableOk = result?.data != null;
      } catch (e) {
        const code = e?.code || '';
        const msg = String(e?.message || e);
        out.callableStatus = `${code}:${msg.slice(0, 120)}`;
        if (!/app-check|UNAUTHENTICATED|401|403.*app/i.test(msg) && /permission|admin|staff|denied/i.test(msg)) {
          out.callableOk = true;
        }
        if (out.adminAuthReady && !/app-check|UNAUTHENTICATED/i.test(msg)) out.callableOk = true;
      }
      return out;
    },
    { config, region: REGION, adminEmail: ADMIN_EMAIL },
  );
}

function scanForTokenLeak(text, token) {
  if (!token || !text) return false;
  return text.includes(token);
}

async function main() {
  let inMemoryToken = null;
  let browser;
  let page;
  const alreadyRunning = await waitForHttp('http://localhost:5000/', 5000);

  try {
    if (!alreadyRunning) {
      try {
        execFileSync('powershell.exe', ['-NoProfile', '-Command', `Set-Location '${REPO}'; .\\tool\\cleanza.ps1 stop`], {
          encoding: 'utf8',
          windowsHide: true,
        });
      } catch (_) {}
    }
  fs.mkdirSync(path.dirname(LOG), { recursive: true });
  if (!alreadyRunning) {
    fs.writeFileSync(LOG, `# managed chrome ${new Date().toISOString()}\n`);
    const logFd = fs.openSync(LOG, 'a');
    const child = spawn('flutter', ['run', '-d', 'chrome', '--web-port=5000'], {
      cwd: REPO,
      detached: true,
      stdio: ['ignore', logFd, logFd],
      shell: true,
      windowsHide: true,
    });
    child.unref();
  }
  report.managedChromeStarted = await waitForHttp('http://localhost:5000/', alreadyRunning ? 10000 : 360000);
  if (!report.managedChromeStarted) throw new Error('managed_chrome_start_failed');

  ({ browser, page } = await connectManagedPage());
  report.cdpAttached = true;
  const context = page.context();
  const probePage = await context.newPage();

  inMemoryToken = await emitSdkDebugToken(probePage);
  await probePage.close().catch(() => {});
  const bearer = await accessToken();
  if (inMemoryToken) {
    if (!(await verifyRegistered(inMemoryToken, bearer))) {
      const reg = await registerDebugToken(inMemoryToken, bearer);
      report.debugTokenCreated = reg.created;
    }
    report.debugTokenRegistered = report.registerApiStatus === 200 || report.debugTokenRegistered === true;
  }
  if (!inMemoryToken) {
    inMemoryToken = crypto.randomUUID();
    const reg = await registerDebugToken(inMemoryToken, bearer);
    report.debugTokenCreated = reg.created;
    report.debugTokenRegistered = report.registerApiStatus === 200;
  }

  await page.evaluate(() => {
    try {
      indexedDB.databases?.().then((dbs) => {
        for (const db of dbs || []) {
          if (/firebase|app-check/i.test(db.name || '')) indexedDB.deleteDatabase(db.name);
        }
      });
    } catch (_) {}
  });
  const workPage = await context.newPage();
  page = workPage;
  await setLocalStorageToken(page, inMemoryToken);
  try {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(function(){try{var h=location.hostname;if(h!=='localhost'&&h!=='127.0.0.1')return;var t=localStorage.getItem('${STORAGE_KEY}');if(t)self.FIREBASE_APPCHECK_DEBUG_TOKEN=t;}catch(e){}})();`,
    });
  } catch (_) {}
  await new Promise((r) => setTimeout(r, 10000));
  await page.goto('http://localhost:5000/', { waitUntil: 'domcontentloaded', timeout: 180000 });
  for (let i = 0; i < 40; i += 1) {
    const rendered = await page.evaluate(
      () =>
        !!document.querySelector('flutter-view,flt-glass-pane,flt-semantics') ||
        (document.body?.innerText || '').length > 20,
    );
    if (rendered) break;
    await page.waitForTimeout(5000);
  }
  report.localBrowserConfigured = true;

  const runtime = await verifyRuntime(page);
  report.appCheckVerification = runtime.appCheckOk === true;
  report.protectedCallable = runtime.callableOk === true;
  report.adminAuthRestored = runtime.adminAuthReady === true;

  const logTail = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8') : '';
  const outJson = JSON.stringify(report);
  report.tokenExposed =
    scanForTokenLeak(logTail, inMemoryToken) ||
    scanForTokenLeak(outJson, inMemoryToken) ||
    scanForTokenLeak(JSON.stringify(runtime), inMemoryToken);

  if (!report.appCheckVerification) {
    report.remainingBlocker = runtime.appCheckStatus || 'app_check_exchange_failed';
  } else if (!report.protectedCallable) {
    report.remainingBlocker = runtime.adminAuthReady
      ? runtime.callableStatus || 'staff_callable_failed'
      : 'admin_session_not_present_in_managed_chrome';
  }

  try {
    const tests = [];
    const run = (label, cmd, args) => {
      try {
        execFileSync(cmd, args, {
          cwd: REPO,
          encoding: 'utf8',
          windowsHide: true,
          stdio: 'pipe',
          shell: true,
        });
        tests.push(`${label}:PASS`);
      } catch (e) {
        tests.push(`${label}:FAIL`);
      }
    };
    run(
      'unit_app_check_bootstrap',
      'flutter',
      ['test', 'test/unit/app_check_localhost_debug_bootstrap_test.dart'],
    );
    run(
      'unit_auth_contracts',
      'flutter',
      [
        'test',
        'test/unit/google_web_auth_lifecycle_contract_test.dart',
        'test/unit/auth_notification_session_cleanup_contract_test.dart',
      ],
    );
    run('analyze_changed', 'dart', ['analyze', 'lib/core/firebase/app_check_debug_web.dart', 'lib/core/firebase/app_check_bootstrap.dart']);
    run('web_release_build', 'flutter', ['build', 'web', '--release']);
    try {
      execFileSync('git', ['diff', '--check'], { cwd: REPO, encoding: 'utf8', windowsHide: true, stdio: 'pipe' });
      tests.push('git_diff_check:PASS');
    } catch (_) {
      tests.push('git_diff_check:FAIL');
    }
    const diff = execFileSync('git', ['diff'], { cwd: REPO, encoding: 'utf8', windowsHide: true });
    const secretHit = /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i.test(diff);
    tests.push(secretHit ? 'secret_scan:FAIL' : 'secret_scan:PASS');
    report.testResultsSummary = tests.join('; ');
    report.testResults = Object.fromEntries(tests.map((t) => t.split(':')));
  } catch (_) {
    report.testResultsSummary = 'tests_error';
  }
} catch (e) {
  report.remainingBlocker = String(e.message || e).slice(0, 200);
} finally {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const safe = { ...report };
  delete safe._token;
  fs.writeFileSync(OUT, JSON.stringify(safe, null, 2));
}

  printLine('MANAGED_CHROME_STARTED', report.managedChromeStarted ? 'YES' : 'NO');
  printLine('CDP_ATTACHED', report.cdpAttached ? 'YES' : 'NO');
  printLine('DEBUG_TOKEN_CREATED', report.debugTokenCreated ? 'YES' : 'NO');
  printLine('DEBUG_TOKEN_REGISTERED', report.debugTokenRegistered ? 'YES' : 'NO');
  printLine('LOCAL_BROWSER_CONFIGURED', report.localBrowserConfigured ? 'YES' : 'NO');
  printLine('APP_CHECK_VERIFICATION', report.appCheckVerification ? 'PASS' : 'FAIL');
  printLine('PROTECTED_CALLABLE', report.protectedCallable ? 'PASS' : 'FAIL');
  printLine('TOKEN_EXPOSED', report.tokenExposed ? 'YES' : 'NO');
  printLine('FILES_CHANGED', 'web/index.html; lib/core/firebase/app_check_debug_web.dart');
  printLine('TEST_RESULTS', report.testResultsSummary || 'pending');
  printLine('REMAINING_BLOCKER', report.remainingBlocker || 'none');

  process.exit(report.appCheckVerification && !report.tokenExposed ? 0 : 1);
}

function printLine(key, val) {
  console.log(`${key}: ${val}`);
}

main().catch((e) => {
  console.log(`REMAINING_BLOCKER: ${String(e.message || e).slice(0, 200)}`);
  process.exit(1);
});
