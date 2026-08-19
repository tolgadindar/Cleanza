/** Action helper for the existing single Flutter-managed Chrome page. */
const path = require('path');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

async function main() {
  const port = process.env.CLEANZA_CHROME_DEBUG_PORT;
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const page = browser.contexts().flatMap((context) => context.pages())[0];
  if (!page) throw new Error('Managed Chrome page not found');
  if (process.env.CLEANZA_GOTO_URL) {
    await page.goto(process.env.CLEANZA_GOTO_URL, {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
  }
  const click = process.env.CLEANZA_CLICK_TEXT;
  if (click) {
    const target = page.getByText(click, { exact: false }).last();
    await target.click({ timeout: 20000, noWaitAfter: true });
  }
  if (process.env.CLEANZA_CLICK_X && process.env.CLEANZA_CLICK_Y) {
    await page.mouse.click(
      Number(process.env.CLEANZA_CLICK_X),
      Number(process.env.CLEANZA_CLICK_Y),
    );
  }
  if (process.env.CLEANZA_KEY) {
    await page.keyboard.press(process.env.CLEANZA_KEY);
  }
  if (process.env.CLEANZA_TYPE_TEXT) {
    await page.keyboard.insertText(process.env.CLEANZA_TYPE_TEXT);
  }
  if (process.env.CLEANZA_WHEEL_Y) {
    await page.mouse.move(500, 650);
    await page.mouse.wheel(0, Number(process.env.CLEANZA_WHEEL_Y));
  }
  if (process.env.CLEANZA_LOGIN_EMAIL) {
    await page.waitForTimeout(1500);
    const inputs = page.locator('input');
    await inputs.first().click({ timeout: 20000 });
    await inputs.first().press('Control+A');
    await inputs.first().pressSequentially(process.env.CLEANZA_LOGIN_EMAIL, {
      delay: 10,
    });
    await page.waitForTimeout(500);
    const password = page.locator('input').nth(1);
    await password.click({ timeout: 20000 });
    await page.keyboard.insertText(process.env.CLEANZA_LOGIN_PASSWORD || '');
  }
  if (process.env.CLEANZA_FILL_VALUE) {
    const index = Number(process.env.CLEANZA_FILL_INDEX || 0);
    const editable = page.locator('input, textarea').nth(index);
    await editable.fill(process.env.CLEANZA_FILL_VALUE, { timeout: 20000 });
  }
  if (process.env.CLEANZA_SUBMIT_TEXT) {
    const target = page
      .getByText(process.env.CLEANZA_SUBMIT_TEXT, { exact: false })
      .last();
    await target.click({ timeout: 20000, noWaitAfter: true });
  }
  await page.waitForTimeout(Number(process.env.CLEANZA_WAIT_MS || 4000));
  if (process.env.CLEANZA_SCREENSHOT) {
    await page.screenshot({
      path: path.resolve(
        __dirname,
        '../../.tool-results/phase11-live',
        process.env.CLEANZA_SCREENSHOT,
      ),
      fullPage: false,
    });
  }
  console.log(
    JSON.stringify(
      {
        url: page.url(),
        body: ((await page.locator('body').innerText()) || '').slice(0, 8000),
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
