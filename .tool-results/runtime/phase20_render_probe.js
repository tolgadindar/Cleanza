const http = require('http');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

function discoverPorts() {
  const ports = new Set();
  for (let p = 9222; p <= 9240; p += 1) ports.add(String(p));
  try {
    const raw = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object -ExpandProperty CommandLine"],
      { encoding: 'utf8', windowsHide: true },
    );
    for (const m of raw.matchAll(/--remote-debugging-port=(\d+)/g)) ports.add(m[1]);
  } catch (_) {}
  return [...ports];
}

async function probePort(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/json/version`, (res) => {
      res.resume();
      resolve(res.statusCode === 200 ? port : null);
    });
    req.on('error', () => resolve(null));
    req.setTimeout(800, () => { req.destroy(); resolve(null); });
  });
}

async function main() {
  let browser;
  let page;
  let mode = 'headless-chrome';

  for (const port of discoverPorts()) {
    const hit = await probePort(port);
    if (!hit) continue;
    try {
      browser = await chromium.connectOverCDP(`http://127.0.0.1:${hit}`, { timeout: 8000 });
      page = browser.contexts().flatMap((c) => c.pages()).find((p) => /localhost:5000/i.test(p.url()));
      if (page) {
        mode = `cdp:${hit}`;
        break;
      }
      await browser.close().catch(() => {});
      browser = null;
    } catch (_) {}
  }

  if (!page) {
    browser = await chromium.launch({ headless: true, channel: 'chrome' });
    page = await browser.newPage();
    mode = 'headless-chrome';
  }

  const errors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', (err) => errors.push(String(err)));

  await page.goto('http://localhost:5000/', { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(15000);

  const state = await page.evaluate(() => ({
    url: location.href,
    bodyLen: (document.body?.innerText || '').trim().length,
    bodyPreview: (document.body?.innerText || '').trim().slice(0, 800),
    flutter: !!document.querySelector('flutter-view, flt-glass-pane, flt-semantics'),
    semantics: document.querySelectorAll('flt-semantics').length,
    canvas: document.querySelectorAll('canvas').length,
  }));

  await page.reload({ waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(12000);

  const refresh = await page.evaluate(() => ({
    bodyLen: (document.body?.innerText || '').trim().length,
    flutter: !!document.querySelector('flutter-view, flt-glass-pane, flt-semantics'),
    bodyPreview: (document.body?.innerText || '').trim().slice(0, 400),
  }));

  const fatal = errors.filter((e) => !/favicon|404|Failed to load resource|recaptcha/i.test(e));

  console.log(JSON.stringify({ mode, state, refresh, fatalErrors: fatal.slice(0, 12) }, null, 2));

  if (mode === 'headless-chrome') await browser.close().catch(() => {});
  else await browser.close().catch(() => {});
}

main().catch((e) => { console.error(e); process.exit(1); });
