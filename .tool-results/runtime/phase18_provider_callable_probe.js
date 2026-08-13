const fs = require('fs');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const PROVIDER_EMAIL = 'p13prov_pri@test.cleanza.local';
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const TEST_RUN = 'AeZFpUZSoFhXpJxG0pWG';

function readFirebaseWebConfig() {
  const src = fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8');
  const pick = (key) => src.match(new RegExp(`${key}:\\s*'([^']+)'`))?.[1];
  return { apiKey: pick('apiKey'), projectId: pick('projectId') };
}

async function connect() {
  const raw = execFileSync('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object -ExpandProperty CommandLine"], { encoding: 'utf8', windowsHide: true });
  const ports = [...raw.matchAll(/--remote-debugging-port=(\d+)/g)].map((m) => m[1]);
  for (const port of ports) {
    const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 8000 });
    const page = browser.contexts().flatMap((c) => c.pages()).find((p) => /localhost:5000/i.test(p.url()));
    if (page) return { browser, page, port };
    await browser.close().catch(() => {});
  }
  throw new Error('no_page');
}

async function main() {
  const { page, port } = await connect();
  const config = readFirebaseWebConfig();
  const session = await page.evaluate(async (email) => {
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
    const emails = rows.map((e) => e?.value?.email);
    const hasAppCheck = !!localStorage.getItem('cleanza_app_check_debug_token');
    return { emails, hasAppCheck };
  }, PROVIDER_EMAIL);

  const result = await Promise.race([
    page.evaluate(async ({ name, data, region, projectId, appId, config, email }) => {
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
        if (String(v.email || '').toLowerCase() === email.toLowerCase()) refreshToken = v.stsTokenManager?.refreshToken;
      }
      if (!refreshToken) throw new Error('refresh_missing');
      const tokRes = await fetch(`https://securetoken.googleapis.com/v1/token?key=${config.apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
      });
      const tokBody = await tokRes.json();
      if (!tokBody.id_token) throw new Error('id_token_missing:' + JSON.stringify(tokBody).slice(0, 120));
      const debugToken = localStorage.getItem('cleanza_app_check_debug_token');
      if (!debugToken) throw new Error('app_check_missing');
      const appCheckRes = await fetch(`https://firebaseappcheck.googleapis.com/v1/projects/${projectId}/apps/${appId}:exchangeDebugToken?key=${config.apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ debug_token: debugToken }),
      });
      const appCheckBody = await appCheckRes.json();
      if (!appCheckRes.ok || !appCheckBody?.token) throw new Error('app_check_' + appCheckRes.status);
      const callableRes = await fetch(`https://${region}-${projectId}.cloudfunctions.net/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokBody.id_token}`, 'X-Firebase-AppCheck': appCheckBody.token },
        body: JSON.stringify({ data }),
      });
      const callableBody = await callableRes.json();
      return { status: callableRes.status, body: callableBody };
    }, { name: 'getProviderAiBrief', data: { environment: 'sandbox', testRunId: TEST_RUN }, region: REGION, projectId: PROJECT, appId: WEB_APP_ID, config, email: PROVIDER_EMAIL }),
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout_60s')), 60000)),
  ]);

  console.log(JSON.stringify({ port, session, result }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
