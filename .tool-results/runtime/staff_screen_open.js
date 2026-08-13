const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

async function collect(page) {
  const text = await page.locator('body').innerText().catch(() => '');
  const semantics = await page.locator('flt-semantics').allTextContents().catch(() => []);
  return {
    url: page.url(),
    bodyLen: text.length,
    bodyPreview: text.slice(0, 2500),
    staffNav: semantics.filter((t) => /Çalışanlar/i.test(t)),
    staffScreenHints: semantics.filter((t) =>
      /Çalışanlar|Personel|Yetki|Oturum|Hesap|staff/i.test(t),
    ),
    privateLeak: /iban|taxNumber|homeAddress|refreshToken|providerFinancePrivate/i.test(
      text,
    ),
  };
}

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:58464', {
    timeout: 15000,
  });
  const page = browser
    .contexts()
    .flatMap((c) => c.pages())
    .find((p) => p.url().includes('localhost:5000'));
  if (!page) throw new Error('page missing');

  await page.waitForTimeout(2000);
  const before = await collect(page);

  const clicked = await page.evaluate(() => {
    const nodes = Array.from(document.querySelectorAll('flt-semantics'));
    const hit = nodes.find((n) => (n.innerText || '').trim().startsWith('Çalışanlar'));
    if (!hit) return false;
    hit.click();
    return true;
  });
  await page.waitForTimeout(6000);
  const after = await collect(page);

  console.log(JSON.stringify({ before, clicked, after }, null, 2));
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
