const fs = require('fs');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
const { bootstrapAppCheck, closeTokenServer } = require('./bootstrap_playwright');

const BASE = process.env.CLEANZA_E2E_BASE || 'http://localhost:5000';

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await bootstrapAppCheck(page, BASE);
  await page.waitForTimeout(8000);
  const semantics = await page.locator('flt-semantics').allTextContents().catch(() => []);
  const body = await page.evaluate(() => document.body?.innerText || '');
  const url = page.url();
  const hasFlutter = await page.evaluate(() => !!document.querySelector('flutter-view,flt-glass-pane,flt-scene-host'));
  await page.screenshot({ path: '.tool-results/provider-corporate-presentation/screenshots/_probe-after-bootstrap-only.png', fullPage: true });
  console.log(JSON.stringify({
    url,
    hasFlutter,
    bodyLen: body.length,
    bodySnippet: body.slice(0, 500),
    semanticsCount: semantics.length,
    semanticsSnippet: semantics.join(' ').slice(0, 500),
  }, null, 2));
  await browser.close();
  closeTokenServer();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
