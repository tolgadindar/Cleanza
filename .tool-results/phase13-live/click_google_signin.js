/** Click Google sign-in on customer login — no navigation reload. */
const path = require('path');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

async function main() {
  const port = process.env.CLEANZA_CHROME_DEBUG_PORT || '64579';
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 60000 });
  const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
  if (!page) throw new Error('page missing');

  await page.waitForSelector('iframe[src*="gsi/button"]', { timeout: 30000 });
  const iframe = page.locator('iframe[src*="gsi/button"]').first();
  const box = await iframe.boundingBox();
  if (!box) throw new Error('Google button iframe has no bounding box');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(8000);

  const out = path.resolve(__dirname, 'phase13-google-clicked.png');
  await page.screenshot({ path: out, fullPage: false });
  console.log(
    JSON.stringify(
      {
        screenshot: out,
        clicked: box,
        url: page.url(),
        pages: page.context().pages().map((p) => p.url()),
        body: ((await page.locator('body').innerText()) || '').slice(0, 1500),
      },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
