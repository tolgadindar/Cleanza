const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

async function waitFlutter(page, ms = 12000) {
  await page.waitForTimeout(ms);
  return page.evaluate(() => ({
    bodyLen: (document.body?.innerText || '').trim().length,
    flutter: !!document.querySelector('flutter-view, flt-glass-pane, flt-semantics'),
    text: (document.body?.innerText || '').trim(),
  }));
}

async function main() {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto('http://localhost:5000/', { waitUntil: 'networkidle', timeout: 120000 });
  let state = await waitFlutter(page, 10000);

  const report = {
    login: state,
    customer: null,
    providerLanding: null,
    checks: {},
    fatalErrors: errors,
  };

  // Open customer workspace from login landing if visible.
  const customerCard = page.getByText('Müşteri', { exact: true });
  if (await customerCard.count()) {
    await customerCard.first().click();
    state = await waitFlutter(page, 12000);
    report.customer = {
      bodyLen: state.bodyLen,
      hasAsistan: /Asistan/i.test(state.text),
      hasOldPromoCard: /Akıllı asistan ile hızlı talep taslağı/i.test(state.text),
      hasIlaclama: /İlaçlama/i.test(state.text),
      hasPeriodic: /Periyodik Bakım/i.test(state.text),
      preview: state.text.slice(0, 1200),
    };
    report.checks.customerFloatingAssistant = report.customer.hasAsistan;
    report.checks.inlineCardRemoved = !report.customer.hasOldPromoCard;
    report.checks.categoryIlaclama = report.customer.hasIlaclama;
    report.checks.categoryPeriodic = report.customer.hasPeriodic;
  }

  await page.goto('http://localhost:5000/', { waitUntil: 'networkidle', timeout: 120000 });
  await waitFlutter(page, 8000);
  const providerCard = page.getByText(/Usta \/ Keşif/i);
  if (await providerCard.count()) {
    await providerCard.first().click();
    state = await waitFlutter(page, 12000);
    report.providerLanding = {
      bodyLen: state.bodyLen,
      hasAsistan: /Asistan/i.test(state.text),
      preview: state.text.slice(0, 800),
    };
    report.checks.providerFloatingAssistant = report.providerLanding.hasAsistan;
  }

  console.log(JSON.stringify(report, null, 2));
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
