const fs = require('fs');
const path = require('path');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
const OUT = path.resolve(__dirname);
const TEST_RUN_ID = 'AeZFpUZSoFhXpJxG0pWG';

(async () => {
  const report = { testRunId: TEST_RUN_ID };
  const browser = await chromium.connectOverCDP('http://127.0.0.1:64579', { timeout: 15000 });
  const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.locator('text=Usta Haritası').click({ force: true, timeout: 15000 });
  await page.waitForTimeout(3000);
  report.header = (await page.locator('body').innerText()).slice(0, 1500);
  await page.screenshot({ path: path.join(OUT, 'phase13-provider-map-nav.png'), fullPage: false });
  report.inputs = await page.evaluate(() =>
    Array.from(document.querySelectorAll('input, textarea')).map((el) => ({
      tag: el.tagName,
      label: el.getAttribute('aria-label') || '',
      placeholder: el.getAttribute('placeholder') || '',
    })),
  );
  try {
    await page.getByRole('textbox', { name: /Sandbox testRunId/i }).fill(TEST_RUN_ID, { timeout: 5000 });
    await page.getByRole('button', { name: 'Uygula' }).click({ timeout: 10000 });
    await page.waitForTimeout(12000);
    report.body = (await page.locator('body').innerText()).slice(0, 4000);
    await page.screenshot({ path: path.join(OUT, 'phase13-provider-map.png'), fullPage: false });
  } catch (e) {
    report.fillError = e.message;
  }
  fs.writeFileSync(path.join(OUT, 'provider-map-probe.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
