/**
 * Probe which App Check exchange endpoint the browser hits (no token output).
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

const OUT = path.join(__dirname, '../.tool-results/runtime/app-check-exchange-path-probe.json');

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

function readFirebaseWebConfig() {
  const src = fs.readFileSync(path.join(__dirname, '../lib/firebase_options.dart'), 'utf8');
  const pick = (key) => src.match(new RegExp(`${key}:\\s*'([^']+)'`))?.[1];
  return {
    apiKey: pick('apiKey'),
    projectId: pick('projectId'),
    appId: pick('appId'),
  };
}

async function main() {
  const { page } = await connectPage();
  const config = readFirebaseWebConfig();
  const events = [];

  page.on('response', async (res) => {
    const url = res.url();
    if (!/firebaseappcheck|content-firebaseappcheck/i.test(url)) return;
    let safeBody = '';
    try {
      safeBody = (await res.text())
        .replace(/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi, '[UUID]')
        .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[JWT]')
        .slice(0, 200);
    } catch (_) {}
    events.push({
      endpoint: url.includes('exchangeDebugToken')
        ? 'exchangeDebugToken'
        : url.includes('exchangeRecaptchaV3Token')
          ? 'exchangeRecaptchaV3Token'
          : url.includes('exchangeRecaptchaEnterpriseToken')
            ? 'exchangeRecaptchaEnterpriseToken'
            : 'other',
      status: res.status(),
      safeBody,
      projectRef: (url.match(/projects\/([^/]+)/) || [])[1] || null,
    });
  });

  await page.goto('http://localhost:5000/', { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForTimeout(45000);

  const browserFetch = await page.evaluate(async (config) => {
    const out = {
      hasGlobal: typeof self.FIREBASE_APPCHECK_DEBUG_TOKEN !== 'undefined',
      globalType: typeof self.FIREBASE_APPCHECK_DEBUG_TOKEN,
      hasLs: false,
      browserExchangeStatus: null,
      browserExchangeError: null,
      endpoint: null,
    };
    try {
      out.hasLs = !!localStorage.getItem('cleanza_app_check_debug_token');
    } catch (_) {}
    const token = localStorage.getItem('cleanza_app_check_debug_token');
    if (!token) return out;
    self.FIREBASE_APPCHECK_DEBUG_TOKEN = token;
    const url = `https://firebaseappcheck.googleapis.com/v1/projects/${config.projectId}/apps/${config.appId}:exchangeDebugToken?key=${config.apiKey}`;
    out.endpoint = 'exchangeDebugToken';
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ debug_token: token, limitedUse: false }),
      });
      out.browserExchangeStatus = res.status;
      const text = await res.text();
      out.browserExchangeError = text
        .replace(/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi, '[UUID]')
        .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[JWT]')
        .slice(0, 200);
    } catch (e) {
      out.browserExchangeError = String(e.message || e).slice(0, 120);
    }
    return out;
  }, config);

  const report = {
    networkEvents: events,
    browserFetch,
    debugModeLikely: browserFetch.globalType === 'string' && browserFetch.hasLs,
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(String(e.message || e).slice(0, 200));
  process.exit(1);
});
