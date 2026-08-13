/** Soft Flutter rebootstrap via CDP (not Page.reload). */
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

async function main() {
  const port = process.env.CLEANZA_CHROME_DEBUG_PORT || '58464';
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, {
    timeout: 15000,
  });
  const pages = browser.contexts().flatMap((c) => c.pages());
  const page =
    pages.find((p) => p.url().includes('localhost:5000')) || pages[0];
  if (!page) throw new Error('No page found');

  const client = await page.context().newCDPSession(page);
  await client.send('Runtime.enable');
  const logs = [];
  client.on('Runtime.consoleAPICalled', (evt) => {
    if (evt.type === 'error') {
      logs.push(
        evt.args
          .map((a) => a.value ?? a.description ?? '')
          .join(' ')
          .slice(0, 800),
      );
    }
  });
  client.on('Runtime.exceptionThrown', (evt) => {
    logs.push(
      evt.exceptionDetails?.exception?.description ||
        evt.exceptionDetails?.text ||
        'exception',
    );
  });

  const before = await page.evaluate(() => ({
    url: location.href,
    semantics: document.querySelectorAll('flt-semantics').length,
    bodyLen: (document.body?.innerText || '').trim().length,
  }));

  const rebootstrap = await page.evaluate(async () => {
    const hash = location.hash;
    document.querySelectorAll('script[src*="flutter_bootstrap"]').forEach((n) =>
      n.remove(),
    );
    document.querySelector('flutter-view')?.remove();
    document.querySelectorAll('flt-semantics').forEach((n) => n.remove());
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `flutter_bootstrap.js?recover=${Date.now()}`;
      s.async = true;
      s.onload = () => resolve('bootstrap-loaded');
      s.onerror = (e) => reject(String(e));
      document.body.appendChild(s);
    });
    if (hash) location.hash = hash;
    return 'rebootstrap-complete';
  });

  await page.waitForTimeout(20000);

  const after = await page.evaluate(() => {
    const text = (document.body?.innerText || '').trim();
    const semantics = Array.from(document.querySelectorAll('flt-semantics'))
      .map((n) => (n.textContent || '').trim())
      .filter(Boolean);
    return {
      url: location.href,
      semanticsCount: semantics.length,
      bodyLen: text.length,
      bodyPreview: text.slice(0, 1200),
      staffNav: semantics.filter((t) => /Çalışanlar|Personel/i.test(t)),
      crmHints: semantics.filter((t) =>
        /CRM|Dashboard|Komut|Çalışanlar|Müşteri/i.test(t),
      ),
      canvas: document.querySelectorAll('canvas').length,
    };
  });

  console.log(
    JSON.stringify(
      {
        before,
        rebootstrap,
        after,
        firstConsoleErrors: logs.slice(0, 5),
        lastConsoleErrors: logs.slice(-5),
      },
      null,
      2,
    ),
  );
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
