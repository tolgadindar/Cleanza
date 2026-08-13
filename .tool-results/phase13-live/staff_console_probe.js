/** Capture staff screen console errors after navigation. */
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:58464', { timeout: 15000 });
  const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
  const client = await page.context().newCDPSession(page);
  const logs = [];
  client.on('Runtime.consoleAPICalled', (evt) => {
    const text = evt.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 500);
    if (evt.type === 'error' || /AppCheck|permission|staff|callable|functions/i.test(text)) {
      logs.push({ type: evt.type, text });
    }
  });
  await client.send('Runtime.enable');
  await page.evaluate(() => {
    if (typeof window.cleanzaCrmNavigate === 'function') window.cleanzaCrmNavigate('calisanlar');
    else window.location.hash = '#/crm/dashboard?section=calisanlar';
  });
  await page.waitForTimeout(2000);
  await page.evaluate(() => {
    const hit = Array.from(document.querySelectorAll('flt-semantics')).find((n) =>
      (n.innerText || '').trim().startsWith('Çalışanlar'),
    );
    if (hit) hit.click();
  });
  await page.waitForTimeout(10000);
  const body = await page.locator('body').innerText();
  console.log(
    JSON.stringify(
      {
        hasError: /yüklenemedi/i.test(body),
        hasOwner: /Cleanza Owner/i.test(body),
        logs: logs.slice(-20),
      },
      null,
      2,
    ),
  );
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
