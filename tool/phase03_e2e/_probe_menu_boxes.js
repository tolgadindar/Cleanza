const { launchBrowser, loginAs, bodyText, screenshot } = require('./helpers');

async function main() {
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await loginAs(page, 0);
  await page.mouse.click(1235, 38);
  await page.waitForTimeout(1500);
  await screenshot(page, 'probe-open-menu.png');
  const all = await page.evaluate(() =>
    [...document.querySelectorAll('flt-semantics')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          t: (el.innerText || '').replace(/\n/g, ' ').slice(0, 70),
          label: el.getAttribute('aria-label'),
          role: el.getAttribute('role'),
          x: Math.round(r.x),
          y: Math.round(r.y),
          w: Math.round(r.width),
          h: Math.round(r.height),
        };
      })
      .filter((x) => x.w > 5 && x.h > 5 && x.x > 700),
  );
  console.log(JSON.stringify(all, null, 2));
  console.log('body has Test Rol', /Test Rolünü Değiştir/.test(await bodyText(page)));
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
