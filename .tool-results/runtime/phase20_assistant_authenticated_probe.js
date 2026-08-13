const fs = require('fs');
const path = require('path');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const OUT = path.resolve(__dirname, '../../.tool-results/phase20-live');
const email = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const password = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';

async function clickText(page, value) {
  const locator = page.getByText(value, { exact: false }).first();
  await locator.click({ timeout: 15000, noWaitAfter: true });
}

async function clickLogin(page) {
  for (const label of ['GİRİŞ YAP', 'Giriş Yap', 'GIRIS YAP']) {
    const locator = page.getByText(label, { exact: false });
    if (await locator.count()) {
      await locator.first().click({ timeout: 10000, noWaitAfter: true });
      return;
    }
  }
  await page.mouse.click(195, 520);
}

async function waitFlutter(page, ms = 10000) {
  await page.waitForTimeout(ms);
  return ((await page.locator('body').innerText()) || '').trim();
}

async function loginSuperTest(page) {
  await page.goto('http://localhost:5000/#/login', {
    waitUntil: 'domcontentloaded',
    timeout: 90000,
  });
  await waitFlutter(page, 15000);
  await page.mouse.click(195, 280);
  await waitFlutter(page, 1500);
  await clickText(page, 'Müşteri');
  await waitFlutter(page, 3000);
  await page.locator('input').first().fill(email, { timeout: 15000 });
  await page.locator('input').nth(1).fill(password, { timeout: 15000 });
  await clickLogin(page);
  await page.waitForURL(/#\/(provider-home|home)/, { timeout: 90000 });
  await waitFlutter(page, 12000);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    startedAt: new Date().toISOString(),
    checks: {},
    pageErrors: [],
    consoleErrors: [],
  };

  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => report.pageErrors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') report.consoleErrors.push(m.text());
  });

  try {
    await loginSuperTest(page);
    report.postLoginUrl = page.url();
    let text = await waitFlutter(page, 2000);

    // Provider home (super test default persona may be provider)
    report.provider = {
      url: page.url(),
      hasRehber: /Cleanza Rehber/i.test(text),
      hasOldAsistanFab: /Asistan Asistan/i.test(text),
      hasOldPromoCard: /Akıllı asistan ile hızlı talep taslağı/i.test(text),
      preview: text.slice(0, 1200),
    };
    report.checks.providerFloatingAssistant = report.provider.hasRehber || !report.provider.hasOldAsistanFab;

    // Navigate to customer home if possible
    await page.goto('http://localhost:5000/#/customer-home', {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    text = await waitFlutter(page, 12000);
    // Scroll to load category grid if present.
    await page.mouse.wheel(0, 600);
    await waitFlutter(page, 2000);
    text = ((await page.locator('body').innerText()) || '').trim();
    report.customer = {
      url: page.url(),
      hasRehber: /Cleanza Rehber/i.test(text),
      hasOldPromoCard: /Akıllı asistan ile hızlı talep taslağı/i.test(text),
      hasIlaclama: /İlaçlama/i.test(text),
      hasPeriodic: /Periyodik Bakım/i.test(text),
      preview: text.slice(0, 1500),
    };
    report.checks.customerFloatingAssistant = report.customer.hasRehber;
    report.checks.inlineCardRemoved = !report.customer.hasOldPromoCard;
    report.checks.categoryIlaclama = report.customer.hasIlaclama;
    report.checks.categoryPeriodic = report.customer.hasPeriodic;

    await page.screenshot({
      path: path.join(OUT, 'customer-home-assistant.png'),
      fullPage: true,
    });

    // Tap assistant if semantics expose label
    const assistant = page.getByText('Cleanza Rehber', { exact: false });
    if (await assistant.count()) {
      await assistant.first().click({ timeout: 8000 });
      await waitFlutter(page, 5000);
      const sheetText = await waitFlutter(page, 2000);
      report.customer.sheetOpened = /Fiyat tahmini bağlayıcı değildir|hizmet ihtiyacınızı/i.test(
        sheetText,
      );
      report.checks.customerSheetOpens = report.customer.sheetOpened === true;
      await page.screenshot({
        path: path.join(OUT, 'customer-assistant-sheet.png'),
        fullPage: true,
      });
    }

    report.checks.whiteScreenStability =
      (report.customer.preview?.length || 0) > 80 &&
      report.pageErrors.length === 0;
    report.pass = Object.values(report.checks).every(Boolean);
  } catch (error) {
    report.error = String(error?.stack || error).slice(0, 2000);
    report.pass = false;
  } finally {
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'assistant-authenticated-probe.json'), JSON.stringify(report, null, 2));
    await browser.close();
  }

  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
