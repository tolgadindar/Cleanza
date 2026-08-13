/** Safe Phase 13 UI probe v4 — wide viewport + semantics dump on failure. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const ADMIN_EMAIL = 'tolgaadindaar3535@gmail.com';
const OUT = path.resolve(__dirname);
const TEST_RUN_ID = process.env.CLEANZA_TEST_RUN_ID || 'AeZFpUZSoFhXpJxG0pWG';

async function connect() {
  const ports = (process.env.CLEANZA_CHROME_DEBUG_PORT || '64579,49317,62823').split(',');
  for (const port of ports) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port.trim()}`, { timeout: 15000 });
      const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
      if (!page) continue;
      await page.setViewportSize({ width: 1440, height: 960 });
      await page.waitForTimeout(1500);
      const body = await page.locator('body').innerText().catch(() => '');
      if (body.includes(ADMIN_EMAIL)) return { port: port.trim(), page, browser, body };
    } catch (_) {}
  }
  throw new Error('Admin CRM session not found');
}

async function clickNav(page, label) {
  const clicked = await page.evaluate((text) => {
    const nodes = Array.from(document.querySelectorAll('flt-semantics'));
    const hit = nodes.find((node) => {
      const value = (node.innerText || '').trim();
      return value === text || value.startsWith(`${text} Sekme`);
    });
    if (!hit) return false;
    hit.click();
    return true;
  }, label);
  if (!clicked) {
    await page.getByRole('tab', { name: new RegExp(label, 'i') }).click({ timeout: 10000 });
  }
  await page.waitForTimeout(2500);
}

async function main() {
  const { port, page, body: initialBody } = await connect();
  const report = {
    capturedAt: new Date().toISOString(),
    port,
    url: page.url(),
    adminVisible: initialBody.includes(ADMIN_EMAIL),
    steps: {},
  };

  await clickNav(page, 'Müşteriler');
  const search = page.getByRole('textbox', { name: /Müşteri adı/i });
  await search.fill('  İLKNUR   IŞIK  ');
  await search.press('Enter');
  await page.waitForTimeout(10000);
  report.steps.customerSearchIlknur = (await page.locator('body').innerText()).slice(0, 3000);
  await search.fill('cleanza.supertest');
  await search.press('Enter');
  await page.waitForTimeout(10000);
  report.steps.customerSearch = (await page.locator('body').innerText()).slice(0, 3000);
  await page.screenshot({ path: path.join(OUT, 'phase13-customers-search.png'), fullPage: false });

  await clickNav(page, 'Usta Haritası');
  report.steps.providerMapHeader = (await page.locator('body').innerText()).slice(0, 800);
  await page.getByRole('textbox', { name: /Sandbox testRunId/i }).fill(TEST_RUN_ID, { timeout: 15000 });
  await page.getByRole('button', { name: 'Uygula' }).click({ timeout: 10000 });
  await page.waitForTimeout(12000);
  report.steps.providerMapLoad = (await page.locator('body').innerText()).slice(0, 3000);
  await page.screenshot({ path: path.join(OUT, 'phase13-provider-map.png'), fullPage: false });

  await page.getByRole('button', { name: 'Operasyon konumu' }).click({ timeout: 10000 });
  await page.waitForTimeout(1500);
  await page.getByRole('textbox', { name: /İş kimliği/i }).fill('missing-job-id', { timeout: 5000 });
  await page.getByRole('button', { name: 'Yetkili erişim' }).click({ timeout: 5000 });
  await page.waitForTimeout(5000);
  report.steps.locationDenial = (await page.locator('body').innerText()).slice(0, 1500);
  await page.screenshot({ path: path.join(OUT, 'phase13-location-denial.png'), fullPage: false });

  await page.getByRole('button', { name: 'Acil sevk' }).click({ timeout: 10000 });
  await page.waitForTimeout(1500);
  await page.getByRole('textbox', { name: /Acil iş kimliği/i }).fill('missing-job-id', { timeout: 5000 });
  await page.getByRole('button', { name: 'Sırala' }).click({ timeout: 5000 });
  await page.waitForTimeout(6000);
  report.steps.emergencyProbe = (await page.locator('body').innerText()).slice(0, 1500);
  await page.screenshot({ path: path.join(OUT, 'phase13-emergency-probe.png'), fullPage: false });

  fs.writeFileSync(path.join(OUT, 'ui-probe-safe.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
