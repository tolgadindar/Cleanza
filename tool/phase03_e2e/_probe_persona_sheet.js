const { launchBrowser, loginAs, screenshot } = require('./helpers');

async function main() {
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await loginAs(page, 0);
  await page.mouse.click(1235, 38);
  await page.waitForTimeout(1000);
  await page.locator('flt-semantics[aria-label="Test Rolünü Değiştir"]').first().click({ force: true });
  await page.waitForTimeout(1500);
  await screenshot(page, 'probe-persona-sheet.png');
  const items = await page.evaluate(() =>
    [...document.querySelectorAll('flt-semantics')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          label: el.getAttribute('aria-label'),
          t: (el.innerText || '').slice(0, 40),
          role: el.getAttribute('role'),
          y: Math.round(r.y),
          h: Math.round(r.height),
        };
      })
      .filter((x) => x.h > 20 && (x.label || x.t)),
  );
  console.log(JSON.stringify(items, null, 2));
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
