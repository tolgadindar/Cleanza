const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:64579', { timeout: 15000 });
  const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
  if (!page) throw new Error('no page');
  await page.setViewportSize({ width: 1440, height: 960 });
  console.log(JSON.stringify({
    url: page.url(),
    body: (await page.locator('body').innerText()).slice(0, 2000),
  }, null, 2));
})().catch((e) => { console.error(e); process.exit(1); });
