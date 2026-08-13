/**
 * Connect Playwright to Cursor Simple Browser (CDP) on localhost:5000.
 */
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

async function probeCdpPort(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/json/version`, (res) => {
      res.resume();
      resolve(res.statusCode === 200 ? port : null);
    });
    req.on('error', () => resolve(null));
    req.setTimeout(500, () => { req.destroy(); resolve(null); });
  });
}

async function connectCursorBrowser() {
  for (const port of discoverCdpPorts()) {
    const hit = await probeCdpPort(port);
    if (!hit) continue;
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${hit}`, { timeout: 12000 });
      const page = browser.contexts().flatMap((c) => c.pages())
        .find((p) => /localhost:5000/i.test(p.url()));
      if (page) return { browser, page, port: hit, ownsBrowser: false };
      await browser.close().catch(() => {});
    } catch (_) {}
  }
  return null;
}

module.exports = { connectCursorBrowser };
