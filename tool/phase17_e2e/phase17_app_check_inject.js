/**
 * Capture SDK App Check debug token from console, register it, persist in localStorage.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const STORAGE_KEY = 'cleanza_app_check_debug_token';
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const TOKEN_RE = /([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/i;

async function cliBearer() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const refresh = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  return (await firebaseAuth.getAccessToken(refresh, [])).access_token;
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
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...headers },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => resolve({ status: res.statusCode, body: raw }));
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function connectPage() {
  const ports = new Set();
  for (let port = 9222; port <= 9240; port += 1) {
    const ok = await new Promise((resolve) => {
      const req = http.get(`http://127.0.0.1:${port}/json/version`, (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      });
      req.on('error', () => resolve(false));
      req.setTimeout(400, () => {
        req.destroy();
        resolve(false);
      });
    });
    if (ok) ports.add(String(port));
  }
  try {
    const raw = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object -ExpandProperty CommandLine"],
      { encoding: 'utf8', windowsHide: true, timeout: 12000 },
    );
    for (const m of raw.matchAll(/--remote-debugging-port=(\d+)/g)) ports.add(m[1]);
  } catch (_) {}
  for (const port of ports) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 10000 });
      const page = browser.contexts().flatMap((c) => c.pages()).find((p) => /:5000/.test(p.url()));
      if (page) return page;
      await browser.close().catch(() => {});
    } catch (_) {}
  }
  throw new Error('cdp_page_missing');
}

(async () => {
  const page = await connectPage();
  let found = null;
  const handler = (msg) => {
    const text = msg.text();
    if (/app check debug token/i.test(text)) {
      const m = text.match(TOKEN_RE);
      if (m) found = m[1];
    }
  };
  page.on('console', handler);
  await page.addInitScript(() => {
    try {
      const h = location.hostname;
      if (h === 'localhost' || h === '127.0.0.1') self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    } catch (_) {}
  });
  try {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(function(){try{var h=location.hostname;if(h!=='localhost'&&h!=='127.0.0.1')return;self.FIREBASE_APPCHECK_DEBUG_TOKEN=true;}catch(e){}})();`,
    });
  } catch (_) {}
  await page.goto('about:blank');
  await page.goto('http://localhost:5000/', { waitUntil: 'domcontentloaded', timeout: 180000 });
  for (let i = 0; i < 36 && !found; i += 1) {
    await page.waitForTimeout(5000);
  }
  page.off('console', handler);
  if (!found) throw new Error('sdk_debug_token_not_emitted');

  const bearer = await cliBearer();
  const reg = await postJson(
    `https://firebaseappcheck.googleapis.com/v1/projects/257449390490/apps/${WEB_APP_ID}/debugTokens`,
    { displayName: 'phase17_browser_session', token: found },
    { Authorization: `Bearer ${bearer}` },
  );
  if (reg.status >= 400 && !/ALREADY_EXISTS|already exists/i.test(reg.body || '')) {
    throw new Error(`register_failed:${reg.status}`);
  }

  const configSrc = fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8');
  const apiKey = configSrc.match(/apiKey:\s*'([^']+)'/)[1];
  const projectId = configSrc.match(/projectId:\s*'([^']+)'/)[1];
  const exchange = await postJson(
    `https://firebaseappcheck.googleapis.com/v1/projects/${projectId}/apps/${WEB_APP_ID}:exchangeDebugToken?key=${apiKey}`,
    { debug_token: found },
  );
  if (exchange.status !== 200) throw new Error(`exchange_failed:${exchange.status}`);

  try {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(function(){try{var h=location.hostname;if(h!=='localhost'&&h!=='127.0.0.1')return;var t=localStorage.getItem('${STORAGE_KEY}');if(t)self.FIREBASE_APPCHECK_DEBUG_TOKEN=t;}catch(e){}})();`,
    });
  } catch (_) {}
  await page.evaluate(
    ({ key, value }) => {
      localStorage.setItem(key, value);
      self.FIREBASE_APPCHECK_DEBUG_TOKEN = value;
    },
    { key: STORAGE_KEY, value: found },
  );
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 180000 });
  console.log(JSON.stringify({ ok: true, registered: true, exchangeStatus: exchange.status }, null, 2));
})().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: String(e.message || e) }));
  process.exit(1);
});
