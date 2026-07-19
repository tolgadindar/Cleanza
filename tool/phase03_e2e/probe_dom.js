/**
 * Probe Flutter web DOM/semantics for E2E feasibility.
 */
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
const fs = require('fs');
const path = require('path');

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto('http://localhost:5000/', { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(8000);
  const info = await page.evaluate(() => {
    const inputs = Array.from(document.querySelectorAll('input')).map((i) => ({
      type: i.type,
      aria: i.getAttribute('aria-label'),
      name: i.name,
    }));
    const sem = Array.from(document.querySelectorAll('flt-semantics')).slice(0, 40).map((el) => ({
      label: el.getAttribute('aria-label'),
      role: el.getAttribute('role'),
      id: el.getAttribute('flt-semantics-identifier') || el.id,
      text: (el.innerText || '').slice(0, 80),
    }));
    const bodyText = (document.body && document.body.innerText) ? document.body.innerText.slice(0, 500) : '';
    return {
      inputs,
      semCount: document.querySelectorAll('flt-semantics').length,
      sem,
      hasCanvas: !!document.querySelector('flt-glass-pane, canvas'),
      bodyText,
    };
  });
  const out = path.resolve(__dirname, '../../.tool-results/phase03-live/dom-probe.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(info, null, 2));
  await page.screenshot({ path: path.resolve(__dirname, '../../.tool-results/phase03-live/dom-probe.png'), fullPage: true });
  console.log(JSON.stringify(info, null, 2));
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
