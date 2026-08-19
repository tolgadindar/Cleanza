const path = require('path');
const fs = require('fs');
const { chromium } = require('../.tooling/playwright/node_modules/playwright');

async function audit(viewport, fileName) {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport });
  await page.goto(process.env.CLEANZA_LANDING_URL || 'http://127.0.0.1:5101/', {
    waitUntil: 'networkidle',
  });
  const serviceCards = page.locator('#services article');
  const body = await page.locator('body').innerText();
  const result = {
    viewport,
    title: await page.title(),
    serviceCardCount: await serviceCards.count(),
    hasFifteenCategoryCopy: body.includes('15 kategori'),
    hasIronwork: body.includes('Demir Doğrama'),
    hasWaterPurification: body.includes('Su Arıtma'),
    hasUnsupportedFixedDistrictPromise: body.includes(
      'Konak, Bornova, Karşıyaka, Buca, Bayraklı, Çiğli, Gaziemir',
    ),
    horizontalOverflow: await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
  };
  await page.screenshot({
    path: (() => {
      const outputDir = path.resolve(__dirname, '../.tool-results/phase18-live');
      fs.mkdirSync(outputDir, { recursive: true });
      return path.join(outputDir, fileName);
    })(),
    fullPage: true,
  });
  await browser.close();
  return result;
}

(async () => {
  const mobile = await audit(
    { width: 390, height: 844 },
    'web-landing-mobile.png',
  );
  const desktop = await audit(
    { width: 1440, height: 1000 },
    'web-landing-desktop.png',
  );
  console.log(JSON.stringify({ mobile, desktop }, null, 2));
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
