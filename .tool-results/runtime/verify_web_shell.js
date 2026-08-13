/** Verify localhost:5000 renders Flutter shell (headless, not user browser). */
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(String(err)));

  const network = {};
  for (const asset of ['flutter_bootstrap.js', 'main.dart.js']) {
    const resp = await page.goto(`http://localhost:5000/${asset}`, {
      waitUntil: 'commit',
    });
    network[asset] = resp ? resp.status() : null;
  }

  await page.goto('http://localhost:5000/#/crm/dashboard', {
    waitUntil: 'networkidle',
    timeout: 120000,
  });
  await page.waitForTimeout(15000);

  const state = await page.evaluate(() => {
    const text = (document.body?.innerText || '').trim();
    const semantics = Array.from(document.querySelectorAll('flt-semantics'))
      .map((n) => (n.textContent || '').trim())
      .filter(Boolean);
    return {
      url: location.href,
      bodyLen: text.length,
      bodyPreview: text.slice(0, 1500),
      semanticsCount: semantics.length,
      staffNav: semantics.filter((t) => /Çalışanlar/i.test(t)),
      crmHints: semantics.filter((t) =>
        /CRM|Dashboard|Komut|Giriş|Google|Çalışanlar/i.test(t),
      ),
      canvas: document.querySelectorAll('canvas').length,
    };
  });

  console.log(
    JSON.stringify(
      {
        network,
        state,
        firstConsoleError: consoleErrors[0] || null,
        consoleErrorCount: consoleErrors.length,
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
