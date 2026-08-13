const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:58464', {
    timeout: 15000,
  });
  const pages = browser.contexts().flatMap((c) => c.pages());
  const out = [];
  for (const page of pages) {
    out.push({ url: page.url(), title: await page.title() });
  }
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
