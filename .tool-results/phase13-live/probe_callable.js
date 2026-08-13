const fs = require('fs');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const ADMIN = 'tolgaadindaar3535@gmail.com';
const apiKey = fs.readFileSync('lib/firebase_options.dart', 'utf8').match(/apiKey:\s*'([^']+)'/)[1];

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:64579', { timeout: 15000 });
  const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
  const result = await page.evaluate(
    async ({ name, data, project, region, adminEmail, apiKey }) => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('firebaseLocalStorageDb');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => resolve(req.result);
      });
      const entries = await new Promise((resolve, reject) => {
        const tx = db.transaction('firebaseLocalStorage', 'readonly');
        const req = tx.objectStore('firebaseLocalStorage').getAll();
        req.onerror = () => reject(req.error);
        req.onsuccess = () => resolve(req.result || []);
      });
      let refreshToken = null;
      for (const entry of entries) {
        const v = entry?.value || {};
        if (String(v.email || '').toLowerCase() === adminEmail) {
          refreshToken = v.stsTokenManager?.refreshToken;
          break;
        }
      }
      if (!refreshToken) throw new Error('no refresh token');
      const tokRes = await fetch(`https://securetoken.googleapis.com/v1/token?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
      });
      const tokBody = await tokRes.json();
      const idToken = tokBody.id_token;
      const res = await fetch(`https://${region}-${project}.cloudfunctions.net/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ data }),
      });
      return res.json();
    },
    {
      name: 'adminGlobalSearch',
      data: { query: 'ilknur', environment: 'sandbox' },
      project: PROJECT,
      region: REGION,
      adminEmail: ADMIN,
      apiKey,
    },
  );
  console.log(JSON.stringify(result, null, 2));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
