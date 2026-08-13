const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
(async () => {
  const browser = await chromium.launch({ headless: false, channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('console', (m) => console.log('CONSOLE', m.type(), m.text().slice(0, 200)));
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)));
  await page.goto('http://localhost:5000/', { waitUntil: 'networkidle', timeout: 180000 });
  for (let i = 0; i < 60; i += 1) {
    await page.waitForTimeout(5000);
    const hasFlutter = await page.evaluate(
      () => !!document.querySelector('flutter-view,flt-glass-pane,flt-semantics'),
    );
    if (hasFlutter) break;
    if (i % 6 === 0) console.log('WAIT', i * 5, 's');
  }
  const info = await page.evaluate(() => ({
    url: location.href,
    htmlLen: document.documentElement.innerHTML.length,
    hasFlutter: !!document.querySelector('flutter-view,flt-glass-pane'),
    text: (document.body.innerText || '').slice(0, 1200),
    inputs: [...document.querySelectorAll('input')].map((i) => ({
      type: i.type,
      aria: i.getAttribute('aria-label'),
    })),
    buttons: [...document.querySelectorAll('flt-semantics[role="button"]')].slice(0, 12).map((el) => ({
      label: el.getAttribute('aria-label'),
      text: (el.innerText || '').slice(0, 60),
    })),
  }));
  console.log(JSON.stringify(info, null, 2));
  await browser.close();
})();
