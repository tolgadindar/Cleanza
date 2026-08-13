const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:64579', { timeout: 15000 });
  const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.getByRole('button', { name: 'Global arama' }).click({ timeout: 15000 });
  await page.waitForTimeout(3000);
  let body = await page.locator('body').innerText();
  console.log('after global arama', body.slice(0, 500));
  await page.evaluate(() => {
    const hit = Array.from(document.querySelectorAll('flt-semantics')).find((n) =>
      (n.innerText || '').trim() === 'Müşteriler Sekme 2 / 11',
    );
    if (hit) hit.click();
  });
  await page.waitForTimeout(3000);
  body = await page.locator('body').innerText();
  console.log('after musteriler tab', body.slice(0, 800));
  const count = await page.getByRole('textbox').count();
  console.log('textbox count', count);
})().catch((e) => { console.error(e); process.exit(1); });
