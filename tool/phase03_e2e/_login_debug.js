/**
 * Temporary login DOM probe — not part of formal evidence.
 */
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
const path = require('path');

const BASE = process.env.CLEANZA_E2E_BASE || 'http://127.0.0.1:5001';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || '';

async function main() {
  if (!PASSWORD) throw new Error('CLEANZA_SUPERTEST_PASSWORD required');
  const browser = await chromium.launch({
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(4000);
  const buttons = page.locator('flt-semantics[role="button"]');
  console.log('buttons', await buttons.count());
  await buttons.nth(0).click({ force: true });
  await page.waitForTimeout(4000);

  const info = await page.evaluate(() => {
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      type: i.type,
      id: i.id,
      name: i.name,
      aria: i.getAttribute('aria-label'),
      value: i.value,
      placeholder: i.placeholder,
      className: i.className,
      parent: i.parentElement && i.parentElement.tagName,
    }));
    const sem = [...document.querySelectorAll('flt-semantics')]
      .slice(0, 50)
      .map((el) => ({
        role: el.getAttribute('role'),
        label: el.getAttribute('aria-label'),
        text: (el.innerText || '').slice(0, 80),
      }));
    return {
      inputs,
      sem,
      text: (document.body.innerText || '').slice(0, 800),
    };
  });
  console.log(JSON.stringify(info, null, 2));

  const inputs = page.locator('input');
  const count = await inputs.count();
  console.log('input count', count);
  if (count >= 2) {
    await inputs.nth(0).click({ force: true });
    await page.keyboard.type(EMAIL, { delay: 20 });
    await inputs.nth(1).click({ force: true });
    await page.keyboard.type(PASSWORD, { delay: 20 });
    const after = await page.evaluate(() =>
      [...document.querySelectorAll('input')].map((i) => ({
        type: i.type,
        valueLen: i.value.length,
        valuePreview: i.type === 'password' ? '[redacted]' : i.value.slice(0, 40),
      })),
    );
    console.log('after type', JSON.stringify(after));
  }

  // Try click submit via semantics
  const submit = page.locator('flt-semantics[role="button"]').filter({
    hasText: /GİRİŞ|Giriş/i,
  });
  console.log('submit matches', await submit.count());
  if ((await submit.count()) > 0) {
    await submit.first().click({ force: true });
  } else {
    await page.getByText(/GİRİŞ YAP/i).first().click({ force: true });
  }
  await page.waitForTimeout(8000);
  const afterLogin = await page.evaluate(() => ({
    text: (document.body.innerText || '').slice(0, 800),
    inputs: [...document.querySelectorAll('input')].map((i) => ({
      type: i.type,
      valueLen: i.value.length,
    })),
  }));
  console.log('after login click', JSON.stringify(afterLogin, null, 2));
  await page.screenshot({
    path: path.resolve(__dirname, '../../.tool-results/phase03-live/login-debug.png'),
    fullPage: true,
  });
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
