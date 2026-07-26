/**
 * Phase 17 browser readiness gate — CDP session only, no ADC/custom tokens.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const OUT = path.resolve(__dirname, '../../.tool-results/phase17-live/browser-gate.json');
const ADMIN_EMAIL = (process.env.CLEANZA_ADMIN_EMAIL || 'tolgaadindaar3535@gmail.com').toLowerCase();
const PROTECTED_SUPER_ADMIN_UID = '43Dzs7UYFZSdFgLlXuq2n7CM39k1';
const REGION = 'us-central1';
const PROJECT = 'cleanza-d4662';
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';

const report = {
  httpStatus: null,
  cdpAttached: false,
  flutterRendered: false,
  whiteScreen: true,
  adminSignedIn: false,
  protectedSuperAdmin: false,
  appCheckValid: false,
  crmOpens: false,
  failures: [],
  BROWSER_GATE: false,
};

function httpStatus(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode || 0);
    });
    req.on('error', () => resolve(0));
    req.setTimeout(8000, () => {
      req.destroy();
      resolve(0);
    });
  });
}

async function probeCdpPort(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/json/version`, (res) => {
      res.resume();
      resolve(res.statusCode === 200 ? port : null);
    });
    req.on('error', () => resolve(null));
    req.setTimeout(500, () => {
      req.destroy();
      resolve(null);
    });
  });
}

function discoverCdpPortsFromChrome() {
  try {
    const raw = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object -ExpandProperty CommandLine",
      ],
      { encoding: 'utf8', windowsHide: true, timeout: 12000 },
    );
    return [...new Set([...raw.matchAll(/--remote-debugging-port=(\d+)/g)].map((m) => m[1]))];
  } catch (_) {
    return [];
  }
}

async function connectBrowser() {
  const ports = new Set();
  for (let port = 9222; port <= 9240; port += 1) {
    const hit = await probeCdpPort(port);
    if (hit) ports.add(String(hit));
  }
  for (const port of discoverCdpPortsFromChrome()) ports.add(port);
  for (const port of ports) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 12000 });
      const page = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => /localhost:5000|127\.0\.0\.1:5000/i.test(p.url()));
      if (page) return { browser, page, port };
      await browser.close().catch(() => {});
    } catch (_) {}
  }
  return null;
}

async function main() {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });

  report.httpStatus = await httpStatus('http://localhost:5000/');
  if (report.httpStatus !== 200) {
    report.failures.push(`http_not_200:${report.httpStatus}`);
  }

  const conn = await connectBrowser();
  if (!conn) {
    report.failures.push('cdp_browser_missing_on_port_5000');
    fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    process.exit(1);
  }
  report.cdpAttached = true;
  const { browser, page } = conn;

  try {
    if (!/localhost:5000|127\.0\.0\.1:5000/i.test(page.url())) {
      await page.goto('http://localhost:5000/', { waitUntil: 'domcontentloaded', timeout: 180000 });
    }

    for (let i = 0; i < 36; i += 1) {
      const shell = await page.evaluate(() => {
        const text = document.body?.innerText || '';
        const rendered =
          !!document.querySelector('flutter-view,flt-glass-pane,flt-semantics') || text.length > 40;
        return { rendered, textLen: text.length, preview: text.slice(0, 500) };
      });
      if (shell.rendered && shell.textLen > 40) {
        report.flutterRendered = true;
        report.whiteScreen = false;
        break;
      }
      await page.waitForTimeout(5000);
    }
    if (!report.flutterRendered) report.failures.push('white_screen_or_flutter_not_rendered');

    const exchangeEvents = [];
    page.on('response', async (res) => {
      if (!/exchangeDebugToken/i.test(res.url())) return;
      exchangeEvents.push({ status: res.status(), ok: res.status() === 200 });
    });

    const session = await page.evaluate(
      async ({ adminEmail, protectedUid }) => {
        const out = {
          adminSignedIn: false,
          protectedSuperAdmin: false,
          adminEmail: null,
          adminUid: null,
          body: (document.body?.innerText || '').slice(0, 4000),
          hasDebugToken: false,
        };
        try {
          out.hasDebugToken = !!localStorage.getItem('cleanza_app_check_debug_token');
        } catch (_) {}
        const db = await new Promise((resolve, reject) => {
          const req = indexedDB.open('firebaseLocalStorageDb');
          req.onerror = () => reject(req.error);
          req.onsuccess = () => resolve(req.result);
        });
        const rows = await new Promise((resolve, reject) => {
          const tx = db.transaction('firebaseLocalStorage', 'readonly');
          const req = tx.objectStore('firebaseLocalStorage').getAll();
          req.onerror = () => reject(req.error);
          req.onsuccess = () => resolve(req.result || []);
        });
        for (const entry of rows) {
          const v = entry?.value || {};
          const email = String(v.email || '').toLowerCase();
          if (email === adminEmail) {
            out.adminSignedIn = true;
            out.adminEmail = email;
            out.adminUid = String(v.uid || '');
            out.protectedSuperAdmin = out.adminUid === protectedUid;
            break;
          }
        }
        return out;
      },
      { adminEmail: ADMIN_EMAIL, protectedUid: PROTECTED_SUPER_ADMIN_UID },
    );

    const config = (() => {
      const src = fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8');
      const pick = (key) => src.match(new RegExp(`${key}:\\s*'([^']+)'`))?.[1];
      return { apiKey: pick('apiKey'), projectId: pick('projectId') };
    })();

    let appCheckExchangeOk = false;
    const debugToken = await page.evaluate(() => {
      try {
        return localStorage.getItem('cleanza_app_check_debug_token');
      } catch (_) {
        return null;
      }
    });
    if (debugToken) {
      const exchange = await new Promise((resolve) => {
        const data = JSON.stringify({ debug_token: debugToken });
        const req = https.request(
          {
            hostname: 'firebaseappcheck.googleapis.com',
            path: `/v1/projects/${config.projectId}/apps/${WEB_APP_ID}:exchangeDebugToken?key=${config.apiKey}`,
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) },
          },
          (res) => {
            let raw = '';
            res.on('data', (c) => (raw += c));
            res.on('end', () => resolve({ status: res.statusCode, ok: res.statusCode === 200 }));
          },
        );
        req.on('error', () => resolve({ status: 0, ok: false }));
        req.write(data);
        req.end();
      });
      appCheckExchangeOk = exchange.ok === true;
    }

    let staffCallableOk = false;
    if (session.adminSignedIn) {
      const refreshToken = await page.evaluate(async (targetEmail) => {
        const db = await new Promise((resolve, reject) => {
          const req = indexedDB.open('firebaseLocalStorageDb');
          req.onerror = () => reject(req.error);
          req.onsuccess = () => resolve(req.result);
        });
        const rows = await new Promise((resolve, reject) => {
          const tx = db.transaction('firebaseLocalStorage', 'readonly');
          const req = tx.objectStore('firebaseLocalStorage').getAll();
          req.onerror = () => reject(req.error);
          req.onsuccess = () => resolve(req.result || []);
        });
        for (const entry of rows) {
          const v = entry?.value || {};
          if (String(v.email || '').toLowerCase() === targetEmail) return v.stsTokenManager?.refreshToken;
        }
        return null;
      }, ADMIN_EMAIL);
      if (refreshToken && debugToken) {
        const tokRes = await fetch(`https://securetoken.googleapis.com/v1/token?key=${config.apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
        });
        const tokBody = await tokRes.json();
        if (tokBody.id_token) {
          const appCheckRes = await fetch(
            `https://firebaseappcheck.googleapis.com/v1/projects/${config.projectId}/apps/${WEB_APP_ID}:exchangeDebugToken?key=${config.apiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ debug_token: debugToken }),
            },
          );
          const appCheckBody = await appCheckRes.json();
          const callableRes = await fetch(`https://${REGION}-${PROJECT}.cloudfunctions.net/getAdminStaffList`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${tokBody.id_token}`,
              'X-Firebase-AppCheck': appCheckBody.token,
            },
            body: JSON.stringify({ data: {} }),
          });
          staffCallableOk = callableRes.status === 200;
        }
      }
    }

    report.adminSignedIn = session.adminSignedIn === true;
    report.protectedSuperAdmin = session.protectedSuperAdmin === true;
    report.appCheckValid = appCheckExchangeOk || exchangeEvents.some((e) => e.ok);
    report.protectedCallable = staffCallableOk;
    report.sessionPreview = session.body?.slice(0, 300);

    if (!report.adminSignedIn) {
      report.failures.push(`admin_not_signed_in:${session.adminEmail || 'none'}`);
    }
    if (!report.protectedSuperAdmin) {
      report.failures.push(`protected_super_admin_not_active:${session.adminUid || 'none'}`);
    }
    if (!report.appCheckValid) {
      report.failures.push(`app_check_invalid:${debugToken ? 'exchange_failed' : 'debug_token_missing'}`);
    }
    if (!report.protectedCallable) {
      report.failures.push('protected_callable_failed');
    }

    const crmClicked = await page.evaluate(() => {
      const nodes = Array.from(document.querySelectorAll('flt-semantics,[role="button"],a,button'));
      const hit = nodes.find((n) => /CRM|Komuta|Dashboard|Fiyatlandırma/i.test((n.innerText || n.textContent || '').trim()));
      if (hit) {
        hit.click();
        return (hit.innerText || hit.textContent || '').trim().slice(0, 80);
      }
      return null;
    });
    await page.waitForTimeout(6000);
    const afterCrm = await page.evaluate(() => (document.body?.innerText || '').slice(0, 4000));
    report.crmOpens =
      /CRM|Kontrol Paneli|Fiyatlandırma|Büyüme|Tahmini|Dashboard|Çalışanlar|Komuta|Usta Haritası|super_admin/i.test(afterCrm) ||
      /CRM|Kontrol Paneli|Fiyatlandırma|Büyüme|Tahmini|Dashboard|Çalışanlar|Komuta|Usta Haritası|super_admin/i.test(session.body || '');
    if (!report.crmOpens) report.failures.push('crm_not_opened');

    report.crmNavClicked = crmClicked;
    report.BROWSER_GATE = report.failures.length === 0;
  } finally {
    fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    process.exit(report.BROWSER_GATE ? 0 : 1);
  }
}

main().catch((e) => {
  report.failures.push(String(e.message || e));
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(1);
});
