/** Soft navigation to pick up fresh flutter bundle (no Page.reload). */
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const ADMIN_EMAIL = 'tolgaadindaar3535@gmail.com';
const PORTS = (process.env.CLEANZA_CHROME_DEBUG_PORT || '58464,64579,49317,62823').split(',');

(async () => {
  let page;
  for (const port of PORTS) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port.trim()}`, {
        timeout: 15000,
      });
      page = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p.url().includes('localhost:5000'));
      if (page) break;
    } catch (_) {}
  }
  if (!page) throw new Error('no browser page');

  await page.goto('http://localhost:5000/#/crm/dashboard?section=calisanlar', {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(20000);

  const body = await page.locator('body').innerText().catch(() => '');
  const labels = await page.getByLabel(/.*/).count().catch(() => 0);
  const report = {
    url: page.url(),
    signedIn: body.includes(ADMIN_EMAIL) || /Çalışanlar|Dashboard/i.test(body),
    hasReason: /İşlem gerekçesi/.test(body),
    hasSandbox: /Sandbox test temsilcisi/.test(body),
    staffAuditLabel: await page.getByLabel('staff-audit-reason').count().catch(() => 0),
    ariaLabels: labels,
    bodyPreview: body.slice(0, 1200),
  };
  console.log(JSON.stringify(report, null, 2));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
