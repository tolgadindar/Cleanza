/** Normal navigation to recover dead DWDS session (preserves auth storage). */
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

(async () => {
  const port = process.env.CLEANZA_CHROME_DEBUG_PORT || '58464';
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, {
    timeout: 15000,
  });
  const pages = browser.contexts().flatMap((c) => c.pages());
  const page =
    pages.find((p) => p.url().includes('localhost:5000')) || pages[0];
  if (!page) throw new Error('No page');

  const client = await page.context().newCDPSession(page);
  await client.send('Runtime.enable');
  const errors = [];
  client.on('Runtime.exceptionThrown', (evt) => {
    errors.push(
      evt.exceptionDetails?.exception?.description ||
        evt.exceptionDetails?.text ||
        'exception',
    );
  });

  await page.goto('http://localhost:5000/#/crm/dashboard', {
    waitUntil: 'networkidle',
    timeout: 120000,
  });
  await page.waitForTimeout(20000);

  const state = await page.evaluate(() => {
    const text = (document.body?.innerText || '').trim();
    const semantics = Array.from(document.querySelectorAll('flt-semantics'))
      .map((n) => (n.textContent || '').trim())
      .filter(Boolean);
    return {
      url: location.href,
      bodyLen: text.length,
      bodyPreview: text.slice(0, 1500),
      semanticsCount: semantics.length,
      staffNav: semantics.filter((t) => /Çalışanlar/i.test(t)),
      crmHints: semantics.filter((t) =>
        /CRM|Dashboard|Komut|Çalışanlar|Müşteri|Giriş|Google/i.test(t),
      ),
      canvas: document.querySelectorAll('canvas').length,
    };
  });

  console.log(
    JSON.stringify(
      { state, firstException: errors[0] || null, exceptionCount: errors.length },
      null,
      2,
    ),
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
