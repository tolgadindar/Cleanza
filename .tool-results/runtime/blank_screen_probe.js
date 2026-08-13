/** Read-only CDP probe for blank-screen recovery (no refresh). */
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

async function main() {
  const port = process.env.CLEANZA_CHROME_DEBUG_PORT || '58464';
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, {
    timeout: 15000,
  });
  const pages = browser.contexts().flatMap((c) => c.pages());
  const page =
    pages.find((p) => p.url().includes('localhost:5000')) || pages[0];
  if (!page) throw new Error('No page found');

  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  const dom = await page.evaluate(() => {
    const bodyText = (document.body?.innerText || '').trim();
    const semantics = document.querySelectorAll('flt-semantics').length;
    const canvas = document.querySelectorAll('canvas').length;
    const flutterView = !!document.querySelector('flutter-view');
    return {
      url: location.href,
      bodyLen: bodyText.length,
      bodyPreview: bodyText.slice(0, 500),
      semantics,
      canvas,
      flutterView,
      title: document.title,
    };
  });

  const network = [];
  for (const name of [
    'flutter_bootstrap.js',
    'main.dart.js',
    'canvaskit',
    'firebase',
    'recaptcha',
  ]) {
    const entry = await page
      .evaluate(async (asset) => {
        const urls = performance
          .getEntriesByType('resource')
          .map((e) => e.name);
        const hit = urls.filter((u) => u.includes(asset));
        return hit.slice(0, 3);
      }, name)
      .catch(() => []);
    network.push({ asset: name, hits: entry });
  }

  const staffNav = await page
    .locator('flt-semantics')
    .filter({ hasText: /Çalışanlar|Personel/i })
    .count()
    .catch(() => 0);

  console.log(
    JSON.stringify(
      {
        dom,
        staffNavMatches: staffNav,
        consoleErrors: consoleErrors.slice(0, 10),
      },
      null,
      2,
    ),
  );
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
