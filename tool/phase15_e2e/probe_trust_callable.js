/** Quick probe for Phase 15 callable errors. */
const path = require('path');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const ADMIN_EMAIL = (process.env.CLEANZA_ADMIN_EMAIL || 'tolgaadindaar3535@gmail.com').toLowerCase();
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const TEST_RUN = 'AeZFpUZSoFhXpJxG0pWG';

function readFirebaseWebConfig() {
  const fs = require('fs');
  const src = fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8');
  const pick = (key) => src.match(new RegExp(`${key}:\\s*'([^']+)'`))?.[1];
  return { apiKey: pick('apiKey'), projectId: pick('projectId'), appId: pick('appId') };
}

async function connectBrowser() {
  const { execFileSync } = require('child_process');
  const raw = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object -ExpandProperty CommandLine"],
    { encoding: 'utf8', windowsHide: true },
  );
  const ports = [...raw.matchAll(/--remote-debugging-port=(\d+)/g)].map((m) => m[1]);
  for (const port of ports) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
      for (const page of browser.contexts().flatMap((c) => c.pages())) {
        if (page.url().includes(':5000')) return { browser, page };
      }
      await browser.close();
    } catch (_) {}
  }
  throw new Error('No browser on :5000');
}

async function callRaw(page, name, data) {
  const config = readFirebaseWebConfig();
  return page.evaluate(
    async ({ name, data, region, projectId, appId, config, adminEmail }) => {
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
      let refreshToken = null;
      for (const entry of rows) {
        const v = entry?.value || {};
        if (String(v.email || '').toLowerCase() === adminEmail) refreshToken = v.stsTokenManager?.refreshToken;
      }
      const tokRes = await fetch(`https://securetoken.googleapis.com/v1/token?key=${config.apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
      });
      const tokBody = await tokRes.json();
      const debugToken = localStorage.getItem('cleanza_app_check_debug_token');
      const appCheckRes = await fetch(
        `https://firebaseappcheck.googleapis.com/v1/projects/${projectId}/apps/${appId}:exchangeDebugToken?key=${config.apiKey}`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ debug_token: debugToken }) },
      );
      const appCheckBody = await appCheckRes.json();
      const callableRes = await fetch(`https://${region}-${projectId}.cloudfunctions.net/${name}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokBody.id_token}`,
          'X-Firebase-AppCheck': appCheckBody.token,
        },
        body: JSON.stringify({ data }),
      });
      const text = await callableRes.text();
      return { status: callableRes.status, body: text };
    },
    { name, data, region: REGION, projectId: PROJECT, appId: WEB_APP_ID, config: readFirebaseWebConfig(), adminEmail: ADMIN_EMAIL },
  );
}

(async () => {
  const { browser, page } = await connectBrowser();
  try {
    const res = await callRaw(page, 'recordProviderTrustEvent', {
      environment: 'sandbox',
      testRunId: TEST_RUN,
      providerId: 'p13prov_pri',
      eventType: 'job_completed_clean',
      sourceId: `probe_${Date.now()}`,
    });
    console.log(JSON.stringify(res, null, 2));
  } finally {
    await browser.close();
  }
})();
