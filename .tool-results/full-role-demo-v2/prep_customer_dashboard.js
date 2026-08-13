/**
 * Prepare Customer dashboard demo checkpoint (sandbox, Super Test persona).
 */
const fs = require('fs');
const path = require('path');
const {
  requirePassword,
  authSession,
  setActiveTestPersona,
  launchBrowser,
  loginAs,
  softReload,
  bodyText,
} = require('../../tool/phase03_e2e/helpers');

const LOCAL = process.env.CLEANZA_E2E_BASE || 'http://127.0.0.1:5000';
const OUT = path.resolve(__dirname, 'demo_checkpoint_customer.json');
const SHOT = path.resolve(__dirname, 'screenshots', 'customer', '01-customer-dashboard.png');

async function main() {
  requirePassword();
  const session = await authSession();
  await setActiveTestPersona(session, 'customer');
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  try {
    await loginAs(page, 0);
    await softReload(page);
    await page.waitForTimeout(2500);
    await page.goto(`${LOCAL}/#/customer-home`, {
      waitUntil: 'domcontentloaded',
      timeout: 120000,
    });
    await page.waitForTimeout(5000);
    const text = await bodyText(page);
    const jU = /NoSuchMethodError|method not found|jU/i.test(text);
    const picker = /Nasıl devam etmek istersin/i.test(text);
    const loginWall = /GİRİŞ YAP|E-posta|Şifre/i.test(text) && !/Ana Sayfa|Aktif İşim/i.test(text);
    const dashboard = /Ana Sayfa|Aktif İşim|Kategori|İş Oluştur/i.test(text);
    fs.mkdirSync(path.dirname(SHOT), { recursive: true });
    await page.screenshot({ path: SHOT, fullPage: true });
    const ready = !jU && !picker && !loginWall && dashboard;
    const checkpoint = {
      demoRole: 'Customer',
      screenName: dashboard ? 'Customer Dashboard (Ana Sayfa)' : loginWall ? 'Login Wall (unexpected)' : 'Customer Home (unverified)',
      localUrl: `${LOCAL}/#/customer-home`,
      dataMode: 'Super Test sandbox (cleanza.supertest@cleanza.com.tr → customer persona)',
      readyForProductOwnerReview: ready ? 'YES' : 'NO',
      blockers: { jU, picker, loginWall, dashboard },
      bodySnippet: text.slice(0, 400),
      screenshot: path.relative(path.resolve(__dirname, '../..'), SHOT).replace(/\\/g, '/'),
      capturedAt: new Date().toISOString(),
    };
    fs.writeFileSync(OUT, JSON.stringify(checkpoint, null, 2));
    console.log(JSON.stringify(checkpoint, null, 2));
    if (!ready) process.exit(2);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(String(e).slice(0, 400));
  process.exit(1);
});
