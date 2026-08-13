/**
 * Live acceptance gates — https://cleanza-app-35ca2.web.app
 * P0: customer email login, no jU error, customer home, deep links.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const LIVE = process.env.CLEANZA_LIVE_BASE || 'https://cleanza-app-35ca2.web.app';
const OUT = path.resolve(__dirname, 'live_acceptance.json');
const SHOTS = path.join(__dirname, 'screenshots', 'live');
const PASSWORD = process.env.CLEANZA_TEST_PASSWORD || process.env.CLEANZA_SUPERTEST_PASSWORD || '';
const CUSTOMER_EMAIL = process.env.CLEANZA_CUSTOMER_EMAIL || 'customer.test@cleanza.com.tr';

function requirePassword() {
  if (!PASSWORD.trim()) throw new Error('CLEANZA_TEST_PASSWORD required');
  return PASSWORD;
}

async function bodyText(page) {
  return page.evaluate(() => document.body?.innerText || '');
}

async function typeFlutter(page, locator, text) {
  await locator.click({ force: true });
  await page.keyboard.press('Control+A');
  await page.keyboard.type(text, { delay: 20 });
}

async function snap(page, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  const p = path.join(SHOTS, `${name}.png`);
  await page.screenshot({ path: p, fullPage: true });
  return p;
}

async function selectCustomerEntry(page) {
  await page.goto(`${LIVE}/#/`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(3000);
  const cards = page.locator('flt-semantics[role="button"]').filter({ hasText: /Müşteri/i });
  if ((await cards.count()) > 0) {
    await cards.first().click({ force: true });
    await page.waitForTimeout(2000);
  }
}

async function customerEmailLogin(page) {
  await selectCustomerEntry(page);
  const emailInput = page.locator('input[aria-label*="posta"], input[type="text"]').first();
  const passInput = page.locator('input[type="password"]').first();
  await typeFlutter(page, emailInput, CUSTOMER_EMAIL);
  await typeFlutter(page, passInput, requirePassword());
  const submit = page.locator('flt-semantics[role="button"]').filter({ hasText: /GİRİŞ YAP/i });
  if ((await submit.count()) > 0) await submit.first().click({ force: true });
  await page.waitForTimeout(10000);
}

async function checkRoute(page, hash, expectRe, label) {
  await page.goto(`${LIVE}/#${hash}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(5000);
  for (let i = 0; i < 2; i++) {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3000);
  }
  const text = await bodyText(page);
  const jU = /NoSuchMethodError|method not found|jU/i.test(text);
  const pass = !jU && expectRe.test(text);
  await snap(page, `live-${label.replace(/[^a-z0-9]+/gi, '-')}`);
  return { label, hash, pass, jU, snippet: text.slice(0, 200) };
}

async function main() {
  const gates = [];
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  try {
    // P0 email login
    await customerEmailLogin(page);
    let text = await bodyText(page);
    const loginJU = /NoSuchMethodError|method not found|jU/i.test(text);
    const loginHome = /Ana Sayfa|Aktif İşim|Kategori/i.test(text);
    await snap(page, 'live-customer-login-after');
    gates.push({
      id: 'P0-LIVE-CUSTOMER-LOGIN',
      pass: !loginJU && loginHome,
      jU: loginJU,
      home: loginHome,
    });

    // Google button visible (not full auth flow)
    await selectCustomerEntry(page);
    const googleBtn = page.locator('flt-semantics[role="button"]').filter({ hasText: /Google ile devam et/i });
    gates.push({
      id: 'P1-LIVE-GOOGLE-BUTTON',
      pass: (await googleBtn.count()) > 0,
    });
    await snap(page, 'live-google-button');

    if (gates[0].pass) {
      for (const [hash, re, label] of [
        ['/job-create', /Kategori|İş|Oluştur|Ana Sayfa/i, 'job-create'],
        ['/messages', /Mesaj|Mesajlar|Ana Sayfa/i, 'messages'],
        ['/settings', /Hesap|Ayar|Profil|Ana Sayfa/i, 'settings'],
        ['/customer-home', /Ana Sayfa|Aktif İşim/i, 'customer-home-refresh'],
      ]) {
        gates.push(await checkRoute(page, hash, re, label));
      }
    }

    const p0Pass = gates.filter((g) => g.id?.startsWith('P0')).every((g) => g.pass);
    const summary = { live: LIVE, gates, p0Pass, at: new Date().toISOString() };
    fs.writeFileSync(OUT, JSON.stringify(summary, null, 2));
    console.log(JSON.stringify({ p0Pass, gates: gates.map((g) => ({ id: g.id || g.label, pass: g.pass })) }, null, 2));
    if (!p0Pass) process.exit(1);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(String(e).slice(0, 400));
  process.exit(1);
});
