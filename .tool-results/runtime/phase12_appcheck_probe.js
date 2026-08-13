/**
 * Probe App Check debug token emission (does not persist token value).
 */
const fs = require('fs');
const path = require('path');

let chromium;
try {
  chromium = require('../../.tooling/playwright/node_modules/playwright').chromium;
} catch (_) {
  chromium = require('playwright').chromium;
}

const OUT = path.resolve(__dirname, '../phase12-live/appcheck-probe.json');
const DEBUG_PORTS = (process.env.CLEANZA_CHROME_DEBUG_PORT || '58464,64579').split(',');

async function connectOrLaunch() {
  for (const port of DEBUG_PORTS) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port.trim()}`, {
        timeout: 8000,
      });
      const page =
        browser
          .contexts()
          .flatMap((c) => c.pages())
          .find((p) => p.url().includes('localhost:5000')) ||
        browser.contexts()[0]?.pages()[0];
      if (page) return { browser, page, mode: `cdp:${port.trim()}` };
      await browser.close().catch(() => {});
    } catch (_) {}
  }
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  return { browser, page, mode: 'launch' };
}

async function main() {
  const report = {
    url: 'http://localhost:5000',
    debugTokenEmitted: false,
    consoleSamples: [],
    pass: false,
    mode: null,
  };

  const { browser, page, mode } = await connectOrLaunch();
  report.mode = mode;
  page.on('console', (msg) => {
    const text = msg.text();
    if (/app check debug token/i.test(text)) {
      report.debugTokenEmitted = true;
      report.consoleSamples.push('App Check debug token message seen in console');
    }
    if (/app check.*(invalid|rejected|403|failed)/i.test(text)) {
      report.consoleSamples.push('App Check rejection pattern seen');
    }
  });

  try {
    if (!page.url().includes('localhost:5000')) {
      await page.goto('http://localhost:5000', {
        waitUntil: 'domcontentloaded',
        timeout: 120000,
      });
    } else {
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 }).catch(() => {});
    }
    await page.waitForTimeout(20000);
    report.title = await page.title();
    report.pass = report.debugTokenEmitted;
  } finally {
    if (mode === 'launch') await browser.close().catch(() => {});
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(report.pass ? 'APPCHECK_DEBUG_TOKEN_EMITTED' : 'APPCHECK_DEBUG_TOKEN_NOT_SEEN');
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
