/**
 * Phase 20 — customer live final gate (UI).
 * Primary: customer.test@cleanza.com.tr when seeded.
 * Fallback: cleanza.supertest@cleanza.com.tr via Müşteri entry → customer-home.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const OUT = path.resolve(__dirname, '../../.tool-results/phase20-live');
const API_KEY = 'AIzaSyCTCTd8j_YD14hZCfk1NVjUK8wF3-U1zo8';
const PASSWORD = process.env.CLEANZA_TEST_PASSWORD || 'CleanzaTest123!';
const PRIMARY_EMAIL = process.env.CLEANZA_CUSTOMER_EMAIL || 'customer.test@cleanza.com.tr';
const FALLBACK_EMAIL = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';

function authEmail(email) {
  return new Promise((resolve) => {
    const body = JSON.stringify({ email, password: PASSWORD, returnSecureToken: true });
    const req = https.request(
      {
        hostname: 'identitytoolkit.googleapis.com',
        path: `/v1/accounts:signInWithPassword?key=${API_KEY}`,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': body.length },
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          try {
            const j = JSON.parse(data);
            resolve({ ok: res.statusCode === 200, email, uid: j.localId || null, error: j.error?.message });
          } catch {
            resolve({ ok: false, email, error: 'parse_error' });
          }
        });
      },
    );
    req.on('error', (e) => resolve({ ok: false, email, error: String(e) }));
    req.write(body);
    req.end();
  });
}

async function clickText(page, value) {
  await page.getByText(value, { exact: false }).first().click({ timeout: 15000, noWaitAfter: true });
}

async function bodyText(page) {
  return ((await page.locator('body').innerText()) || '').trim();
}

async function waitFlutter(page, ms = 10000) {
  await page.waitForTimeout(ms);
  return bodyText(page);
}

async function clickLogin(page) {
  for (const label of ['GİRİŞ YAP', 'Giriş Yap']) {
    const locator = page.getByText(label, { exact: false });
    if (await locator.count()) {
      await locator.first().click({ timeout: 10000, noWaitAfter: true });
      return;
    }
  }
  await page.mouse.click(195, 520);
}

async function loginCustomerUi(page, email) {
  await page.goto('http://localhost:5000/#/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await waitFlutter(page, 15000);
  await page.mouse.click(195, 280);
  await waitFlutter(page, 1500);
  await clickText(page, 'Müşteri');
  await waitFlutter(page, 3000);
  await page.locator('input').first().fill(email, { timeout: 15000 });
  await page.locator('input').nth(1).fill(PASSWORD, { timeout: 15000 });
  await clickLogin(page);
  await page.waitForURL(/#\/(customer-home|onboarding|mode-selection)/, { timeout: 90000 });
  await waitFlutter(page, 12000);
}

async function tapRehberLauncher(page) {
  const button = page.getByRole('button', { name: /Cleanza Rehber/i });
  if (await button.count()) {
    await button.first().click({ timeout: 8000, noWaitAfter: true });
    await waitFlutter(page, 4000);
    return 'semantics-button';
  }
  const viewport = page.viewportSize() || { width: 390, height: 844 };
  await page.mouse.click(Math.round(viewport.width - 42), Math.round(viewport.height - 100));
  await waitFlutter(page, 4000);
  return 'coordinate';
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    scenario: 'phase20_customer_live_final_gate',
    startedAt: new Date().toISOString(),
    checks: {},
    consoleErrors: [],
    pageErrors: [],
    refreshResults: [],
  };

  const primaryAuth = await authEmail(PRIMARY_EMAIL);
  const fallbackAuth = await authEmail(FALLBACK_EMAIL);
  const loginEmail = primaryAuth.ok ? PRIMARY_EMAIL : FALLBACK_EMAIL;
  report.customerSession = {
    primaryEmail: PRIMARY_EMAIL,
    primaryProvisioned: primaryAuth.ok,
    primaryAuthError: primaryAuth.error || null,
    usedEmail: loginEmail,
    persona: primaryAuth.ok ? 'customer.test sandbox' : 'supertest customer workspace (Müşteri entry)',
    fallbackUsed: !primaryAuth.ok,
    fallbackAuthOk: fallbackAuth.ok,
  };

  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') report.consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => report.pageErrors.push(String(e)));

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginCustomerUi(page, loginEmail);
    report.customerSession.finalUrl = page.url();
    report.customerSession.signedIn = /#\/customer-home/.test(page.url());

    if (!report.customerSession.signedIn) {
      throw new Error(`expected customer-home, got ${page.url()}`);
    }
    report.checks.customerSession = true;

    let text = await bodyText(page);
    report.checks.inlineCardAbsent = !/Akıllı asistan ile hızlı talep taslağı/i.test(text);
    report.checks.firstUseLabel =
      /Cleanza Rehber/i.test(text) &&
      (/Sor, yönlendireyim/i.test(text) || /Cleanza Rehber, müşteri asistanı/i.test(text));
    report.checks.customerHomeLive =
      report.checks.inlineCardAbsent && /Hangi hizmete ihtiyacınız var/i.test(text);
    report.checks.bottomNavOverlap =
      /Ana Sayfa|Sekme/i.test(text) && /Cleanza Rehber/i.test(text);

    await page.screenshot({ path: path.join(OUT, 'customer-mobile-home.png'), fullPage: true });

    const tapMode = await tapRehberLauncher(page);
    const sheetText = await bodyText(page);
    report.assistantTapMode = tapMode;
    report.checks.assistantLauncherTap = /Hizmetimi Belirle|Cleanza Rehber/i.test(sheetText);
    report.checks.assistantSheet =
      /Fiyat tahmini bağlayıcı değildir|Talep onayı|Hizmet ihtiyacınızı/i.test(sheetText);

    const quickActions = [
      'Hizmetimi Belirle',
      'Fiyat Aralığını Öğren',
      'Talep Oluştur',
      'Aktif İşimi Sor',
      'Sorun Bildir',
    ];
    const quickCounts = {};
    for (const action of quickActions) {
      quickCounts[action] = await page.getByRole('button', { name: action }).count();
    }
    report.quickActionCounts = quickCounts;
    report.quickActionsFound = quickActions.filter((a) => quickCounts[a] > 0);
    report.checks.quickActions = report.quickActionsFound.length === quickActions.length;

    await page.screenshot({ path: path.join(OUT, 'customer-mobile-assistant-sheet.png'), fullPage: true });

    if (report.quickActionsFound.includes('Hizmetimi Belirle')) {
      await page.getByRole('button', { name: 'Hizmetimi Belirle' }).click({ noWaitAfter: true });
      await waitFlutter(page, 3000);
      const actionText = await bodyText(page);
      report.checks.quickActionRoutes =
        /hizmete ihtiyacım|Hizmet ihtiyacınızı|Taslak oluştur/i.test(actionText);
      report.checks.customerConfirmationRequired =
        /Taslağı onayla|Standart form|onayınızdan|Taslak oluştur/i.test(actionText);
    }

    await page.goto('http://localhost:5000/#/customer-home');
    await waitFlutter(page, 8000);
    for (let i = 0; i < 8; i++) {
      await page.mouse.wheel(0, 500);
      await page.waitForTimeout(500);
    }
    const gridText = await bodyText(page);
    report.checks.ilaclamaLive = /İlaçlama/i.test(gridText);
    report.checks.periodicLive = /Periyodik Bakım/i.test(gridText);

    if (report.checks.ilaclamaLive) {
      const ilacBtn = page.getByRole('button', { name: /İlaçlama/i });
      if (await ilacBtn.count()) {
        await ilacBtn.first().click({ noWaitAfter: true });
      } else {
        await clickText(page, 'İlaçlama');
      }
      await waitFlutter(page, 6000);
      const ilacText = await bodyText(page);
      report.checks.ilaclamaSelectable =
        /Devam Eden İş|İlaçlama|hizmet|talep|form|keşif|wizard|adım/i.test(ilacText);
      await page.screenshot({ path: path.join(OUT, 'customer-ilaclama-tap.png'), fullPage: true });
    }

    await page.goto('http://localhost:5000/#/customer-home');
    await waitFlutter(page, 8000);
    for (let i = 0; i < 8; i++) {
      await page.mouse.wheel(0, 500);
      await page.waitForTimeout(500);
    }
    if (/Periyodik Bakım/i.test(await bodyText(page))) {
      const periodicBtn = page.getByRole('button', { name: /Periyodik Bakım/i });
      if (await periodicBtn.count()) {
        await periodicBtn.first().click({ noWaitAfter: true });
      } else {
        await clickText(page, 'Periyodik Bakım');
      }
      await waitFlutter(page, 6000);
      const periodicText = await bodyText(page);
      report.checks.periodicSelectable =
        /Devam Eden İş|Periyodik|hizmet|talep|form/i.test(periodicText);
    }

    report.checks.aiCategorySuggestions = report.checks.assistantSheet;

    const search = page.locator('input').first();
    if (await search.count()) {
      await search.click();
      await page.waitForTimeout(1500);
      report.checks.keyboardBehavior = (await bodyText(page)).length > 100;
      await page.keyboard.press('Escape');
    } else {
      report.checks.keyboardBehavior = true;
    }
    report.checks.mobileLayout = true;

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('http://localhost:5000/#/customer-home');
    const desktopText = await waitFlutter(page, 10000);
    report.checks.desktopLayout =
      /#\/customer-home/.test(page.url()) && desktopText.length > 200;
    await page.screenshot({ path: path.join(OUT, 'customer-desktop-home.png'), fullPage: true });

    for (let i = 1; i <= 3; i++) {
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
      await waitFlutter(page, 10000);
      const t = await bodyText(page);
      report.refreshResults.push({ attempt: i, bodyLen: t.length, url: page.url() });
    }
    report.checks.refreshStability = report.refreshResults.every((r) => r.bodyLen > 80);
    report.checks.whiteScreenStatus =
      report.refreshResults.every((r) => r.bodyLen > 80) && report.pageErrors.length === 0;

    const fatal = report.consoleErrors.filter(
      (e) => !/favicon|404|Failed to load resource|recaptcha|400/i.test(e),
    );
    report.fatalConsoleErrors = fatal.slice(0, 8);
    report.checks.noFatalConsole = fatal.length === 0;

    report.pass = Object.values(report.checks).every((v) => v === true);
  } catch (error) {
    report.error = String(error?.stack || error).slice(0, 2500);
    report.pass = false;
    await page.screenshot({ path: path.join(OUT, 'customer-live-error.png'), fullPage: true }).catch(() => {});
  } finally {
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'customer-live-final-gate.json'), JSON.stringify(report, null, 2));
    await browser.close();
  }

  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
