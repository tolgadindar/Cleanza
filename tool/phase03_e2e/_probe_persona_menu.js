/**
 * Probe profile menu click coordinates / DOM for persona switch.
 */
const {
  requirePassword,
  launchBrowser,
  loginAs,
  bodyText,
  screenshot,
} = require('./helpers');

async function main() {
  requirePassword();
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await loginAs(page, 0);
  await page.mouse.click(1240, 36);
  await page.waitForTimeout(1500);
  await screenshot(page, 'probe-menu.png');
  const info = await page.evaluate(() => {
    const sem = [...document.querySelectorAll('flt-semantics')].map((el) => ({
      role: el.getAttribute('role'),
      label: el.getAttribute('aria-label'),
      text: (el.innerText || '').slice(0, 80),
    }));
    return {
      text: (document.body.innerText || '').slice(0, 1200),
      sem: sem.filter((s) => /Test|Rol|Hesap|Keşif|Müşteri|Çıkış/i.test(s.text + (s.label || ''))),
    };
  });
  console.log(JSON.stringify(info, null, 2));
  // Try click by text content via bounding box of flt-semantics
  const box = await page.evaluate(() => {
    const el = [...document.querySelectorAll('flt-semantics')].find((e) =>
      (e.innerText || '').includes('Test Rolünü Değiştir'),
    );
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
  });
  console.log('box', box);
  if (box && box.w > 0) {
    await page.mouse.click(box.x, box.y);
    await page.waitForTimeout(1500);
    await screenshot(page, 'probe-after-role-click.png');
    console.log('after', (await bodyText(page)).slice(0, 500));
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
