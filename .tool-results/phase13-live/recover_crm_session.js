/** Recover CRM session in existing Flutter-managed Chrome tab (no hard refresh). */
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

async function main() {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:64579', {
    timeout: 20000,
  });
  const page = browser
    .contexts()
    .flatMap((c) => c.pages())
    .find((p) => p.url().includes('localhost:5000'));
  if (!page) throw new Error('localhost:5000 tab missing');

  const logs = [];
  page.on('console', (m) => logs.push(`${m.type()}:${m.text()}`));
  page.on('pageerror', (e) => logs.push(`PAGEERROR:${e.message}`));

  const clicked = await page.evaluate(() => {
    const el = document.querySelector(
      'flt-semantics-placeholder[aria-label="Enable accessibility"]',
    );
    if (!el) return false;
    el.click();
    return true;
  });
  console.log('accessibility_clicked', clicked);

  for (let i = 0; i < 24; i += 1) {
    await page.waitForTimeout(5000);
    const sem = await page.locator('flt-semantics').count();
    const body = await page.locator('body').innerText().catch(() => '');
    console.log(`t=${i * 5}s sem=${sem} body=${body.slice(0, 180)}`);
    if (/Usta Haritas|Sandbox testRunId|CRM|Dashboard|tolgaadindaar/i.test(body)) {
      break;
    }
  }

  const snap = await page.accessibility.snapshot();
  const names = [];
  const walk = (node) => {
    if (!node) return;
    if (node.name) names.push(node.name);
    for (const child of node.children || []) walk(child);
  };
  walk(snap);
  console.log('NAMES', names.join(' | ').slice(0, 3000));
  console.log('LOGTAIL', logs.slice(-20).join('\n'));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
