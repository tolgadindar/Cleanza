/** Rendered Chrome verification for strict Super Test public-customer login. */
const fs = require('fs');
const path = require('path');

const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
const outDir = path.resolve(__dirname, '../../.tool-results/phase11-live');
const email = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const password = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';

async function clickText(page, value) {
  const locator = page.getByText(value, { exact: false }).first();
  await locator.click({ timeout: 15000, noWaitAfter: true });
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const evidence = {
    scenario: 'strict_supertest_public_customer_login',
    startedAt: new Date().toISOString(),
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
    screenshots: [],
    pass: false,
  };
  const browser = await chromium.launch({ channel: 'chrome', headless: false });
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') evidence.consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => evidence.pageErrors.push(String(error)));
  page.on('requestfailed', (request) =>
    evidence.failedRequests.push({
      url: request.url(),
      method: request.method(),
      failure: request.failure()?.errorText || 'unknown',
    }),
  );

  try {
    const response = await page.goto('http://localhost:5000/#/login', {
      waitUntil: 'domcontentloaded',
      timeout: 90000,
    });
    evidence.http = response?.status() || null;
    await page.waitForTimeout(20000);
    if ((await page.locator('flutter-view, flt-glass-pane').count()) === 0) {
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForTimeout(15000);
    }
    await page.mouse.click(720, 480);
    await page.waitForTimeout(1500);
    await clickText(page, 'Müşteri');
    await page.waitForTimeout(3000);

    const emailInput = page.locator('input').first();
    const passwordInput = page.locator('input').nth(1);
    await emailInput.fill(email, { timeout: 15000 });
    await passwordInput.fill(password, { timeout: 15000 });
    await page.screenshot({
      path: path.join(outDir, 'strict-login-01-ready.png'),
      fullPage: true,
    });
    evidence.screenshots.push('strict-login-01-ready.png');
    await clickText(page, 'Giriş Yap');
    await page.waitForURL(/#\/provider-home(?:\?|$)/, { timeout: 90000 });
    await page.waitForTimeout(10000);
    evidence.finalUrl = page.url();
    evidence.bodyText = ((await page.locator('body').innerText()) || '').slice(0, 4000);
    evidence.providerHomeRendered =
      /provider-home/.test(evidence.finalUrl) &&
      /Aktif|İş|Keşif|Ekip|Usta|Cleanza/i.test(evidence.bodyText);
    evidence.visibleTechnicalError =
      /permission-denied|cloud_firestore|firebase_auth|stack trace|uncaught/i.test(
        evidence.bodyText,
      );
    await page.screenshot({
      path: path.join(outDir, 'strict-login-02-provider-home.png'),
      fullPage: true,
    });
    evidence.screenshots.push('strict-login-02-provider-home.png');
    evidence.pass =
      evidence.http === 200 &&
      evidence.finalUrl === 'http://localhost:5000/#/provider-home' &&
      evidence.providerHomeRendered &&
      !evidence.visibleTechnicalError &&
      evidence.pageErrors.length === 0;
  } catch (error) {
    evidence.error = String(error && error.stack ? error.stack : error).slice(0, 2000);
    evidence.finalUrl = page.url();
    await page.screenshot({
      path: path.join(outDir, 'strict-login-error.png'),
      fullPage: true,
    }).catch(() => null);
  } finally {
    evidence.finishedAt = new Date().toISOString();
    fs.writeFileSync(
      path.join(outDir, 'strict-public-login-live.json'),
      JSON.stringify(evidence, null, 2),
    );
    await browser.close();
  }
  console.log(JSON.stringify(evidence, null, 2));
  process.exit(evidence.pass ? 0 : 2);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
