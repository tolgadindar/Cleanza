/** Post-recovery CRM + Çalışanlar verification via existing CDP tab. */
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

async function collectState(page) {
  return page.evaluate(() => {
    const text = (document.body?.innerText || '').trim();
    const semantics = Array.from(document.querySelectorAll('flt-semantics'))
      .map((n) => (n.textContent || '').trim())
      .filter(Boolean);
    return {
      url: location.href,
      title: document.title,
      bodyLen: text.length,
      bodyPreview: text.slice(0, 2000),
      semanticsCount: semantics.length,
      canvas: document.querySelectorAll('canvas').length,
      flutterView: !!document.querySelector('flutter-view'),
      crmHints: semantics.filter((t) =>
        /CRM|Dashboard|Komut|Çalışanlar|Müşteri|Usta|İşler|Giriş|Google/i.test(t),
      ),
      staffNav: semantics.filter((t) => /Çalışanlar/i.test(t)),
      loginHints: semantics.filter((t) =>
        /Giriş|Google|Hesap|Sign in|Oturum/i.test(t),
      ),
      privateFinance: semantics.filter((t) =>
        /private finance|gizli finans|banka hesabı|IBAN/i.test(t),
      ),
    };
  });
}

async function tapByText(page, pattern) {
  const locator = page.locator('flt-semantics').filter({ hasText: pattern });
  const count = await locator.count();
  if (count === 0) return { tapped: false, count: 0 };
  await locator.first().click({ timeout: 15000 });
  return { tapped: true, count };
}

async function main() {
  const port = process.env.CLEANZA_CHROME_DEBUG_PORT || '58464';
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, {
    timeout: 15000,
  });

  const pages = browser.contexts().flatMap((c) => c.pages());
  const page =
    pages.find((p) => p.url().includes('localhost:5000')) || pages[0];
  if (!page) throw new Error('No localhost:5000 page on CDP');

  const client = await page.context().newCDPSession(page);
  await client.send('Runtime.enable');
  const consoleErrors = [];
  client.on('Runtime.exceptionThrown', (evt) => {
    consoleErrors.push(
      evt.exceptionDetails?.exception?.description ||
        evt.exceptionDetails?.text ||
        'exception',
    );
  });
  client.on('Runtime.consoleAPICalled', (evt) => {
    if (evt.type === 'error') {
      consoleErrors.push(
        evt.args
          .map((a) => a.value ?? a.description ?? '')
          .join(' ')
          .slice(0, 500),
      );
    }
  });

  const dashboard = await collectState(page);

  let staffTap = { tapped: false, count: 0 };
  let staffScreen = null;
  if (dashboard.staffNav.length > 0) {
    staffTap = await tapByText(page, /Çalışanlar/);
    await page.waitForTimeout(5000);
    staffScreen = await collectState(page);
  }

  const network = {};
  for (const asset of ['flutter_bootstrap.js', 'main.dart.js']) {
    const hits = await page.evaluate((name) => {
      return performance
        .getEntriesByType('resource')
        .filter((e) => e.name.includes(name))
        .map((e) => ({ name: e.name, duration: e.duration }));
    }, asset);
    network[asset] = hits.slice(0, 2);
  }

  console.log(
    JSON.stringify(
      {
        dashboard,
        staffTap,
        staffScreen,
        network,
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
