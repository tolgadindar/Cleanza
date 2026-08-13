const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const port = process.env.CLEANZA_CHROME_DEBUG_PORT || '58464';
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, {
    timeout: 15000,
  });
  const pages = browser.contexts().flatMap((c) => c.pages());
  const outDir = path.join(__dirname, 'recovery-screenshots');
  fs.mkdirSync(outDir, { recursive: true });

  const report = [];
  for (const page of pages) {
    const shot = path.join(
      outDir,
      `page-${Buffer.from(page.url()).toString('base64url').slice(0, 24)}.png`,
    );
    await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
    const evalState = await page.evaluate(() => ({
      url: location.href,
      bodyText: (document.body?.innerText || '').slice(0, 500),
      semantics: document.querySelectorAll('flt-semantics').length,
      semanticsHost: document.querySelectorAll('flt-semantics-host').length,
      canvas: document.querySelectorAll('canvas').length,
      flutterView: !!document.querySelector('flutter-view'),
      ariaNodes: Array.from(
        document.querySelectorAll('[aria-label],[role]'),
      ).map((n) => ({
        role: n.getAttribute('role'),
        label: n.getAttribute('aria-label'),
        text: (n.textContent || '').trim().slice(0, 80),
      })),
    }));
    report.push({ url: page.url(), shot, ...evalState });
  }
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
