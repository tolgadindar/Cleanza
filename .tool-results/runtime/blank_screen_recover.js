/** CDP probe + soft recovery without Page.reload. */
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
      logs.push({
        type: evt.type,
        text: evt.args
          .map((a) => a.value ?? a.description ?? '')
          .join(' ')
          .slice(0, 800),
      });
    }
  });
  client.on('Runtime.exceptionThrown', (evt) => {
    logs.push({
      type: 'exception',
      text:
        evt.exceptionDetails?.exception?.description ||
        evt.exceptionDetails?.text ||
        'unknown',
    });
  });

  const dom = await page.evaluate(() => ({
    url: location.href,
    bodyLen: (document.body?.innerText || '').trim().length,
    semantics: document.querySelectorAll('flt-semantics').length,
    canvas: document.querySelectorAll('canvas').length,
    flutterView: !!document.querySelector('flutter-view'),
  }));

  const recovery = await page.evaluate(async () => {
    const attempts = [];
    try {
      if (typeof window.$dartHotRestart === 'function') {
        await window.$dartHotRestart();
        attempts.push('dartHotRestart:ok');
      } else {
        attempts.push('dartHotRestart:missing');
      }
    } catch (e) {
      attempts.push(`dartHotRestart:error:${e}`);
    }
    return attempts;
  });

  await page.waitForTimeout(10000);

  const domAfter = await page.evaluate(() => ({
    bodyLen: (document.body?.innerText || '').trim().length,
    semantics: document.querySelectorAll('flt-semantics').length,
    canvas: document.querySelectorAll('canvas').length,
    bodyPreview: (document.body?.innerText || '').trim().slice(0, 800),
    staffNav: Array.from(document.querySelectorAll('flt-semantics'))
      .map((n) => n.textContent || '')
      .filter((t) => /Çalışanlar|Personel|CRM|Dashboard/i.test(t))
      .slice(0, 20),
  }));

  console.log(
    JSON.stringify({ dom, recovery, domAfter, logs: logs.slice(-15) }, null, 2),
  );
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
