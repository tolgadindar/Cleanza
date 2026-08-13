const http = require('http');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

function discoverCdpPorts() {
  const ports = new Set();
  for (let p = 9222; p <= 9240; p += 1) ports.add(String(p));
  try {
    const raw = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object -ExpandProperty CommandLine"],
      { encoding: 'utf8', windowsHide: true, timeout: 12000 },
    );
    for (const m of raw.matchAll(/--remote-debugging-port=(\d+)/g)) ports.add(m[1]);
  } catch (_) {}
  return [...ports];
}

async function probe(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/json/list`, (res) => {
      let buf = '';
      res.on('data', (c) => (buf += c));
      res.on('end', () => {
        try { resolve({ port, tabs: JSON.parse(buf) }); } catch { resolve({ port, tabs: [] }); }
      });
    });
    req.on('error', () => resolve(null));
    req.setTimeout(800, () => { req.destroy(); resolve(null); });
  });
}

(async () => {
  for (const port of discoverCdpPorts()) {
    const hit = await probe(port);
    if (!hit || !hit.tabs.length) continue;
    console.log('PORT', port, 'tabs', hit.tabs.map((t) => t.url));
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 8000 });
      for (const ctx of browser.contexts()) {
        for (const page of ctx.pages()) {
          if (!/localhost:5000|127\.0\.0\.1:5000/i.test(page.url())) continue;
          const info = await page.evaluate(async () => {
            const emails = [];
            try {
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
              for (const e of rows) emails.push({ email: e?.value?.email, uid: e?.value?.uid });
            } catch (e) {
              emails.push({ error: String(e.message || e) });
            }
            return {
              url: location.href,
              hasAppCheck: !!localStorage.getItem('cleanza_app_check_debug_token'),
              emails,
            };
          });
          console.log('SESSION', JSON.stringify(info));
        }
      }
      await browser.close().catch(() => {});
    } catch (e) {
      console.log('CONNECT_FAIL', port, e.message);
    }
  }
})().catch((e) => { console.error(e); process.exit(1); });
