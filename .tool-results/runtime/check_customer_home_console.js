const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

(async () => {
  const url = 'http://localhost:5000/#/customer-home';
  const errors = [];
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err.message || err)));
  let httpStatus = 0;
  let bodySnippet = '';
  try {
    const resp = await page.goto(url, { waitUntil: 'networkidle', timeout: 90000 });
    httpStatus = resp ? resp.status() : 0;
    await page.waitForTimeout(8000);
    bodySnippet = await page.evaluate(() => (document.body?.innerText || '').slice(0, 400));
  } catch (e) {
    errors.push(`NAV_ERROR:${String(e.message || e).slice(0, 300)}`);
  }
  const black = bodySnippet.trim().length < 20;
  console.log(
    JSON.stringify({
      httpStatus,
      blackScreen: black,
      bodySnippet,
      consoleErrors: errors.slice(0, 10),
    }),
  );
  await browser.close();
})();
