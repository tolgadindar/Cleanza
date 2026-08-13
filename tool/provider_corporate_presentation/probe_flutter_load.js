const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('console', (m) => console.log('CONSOLE', m.type(), m.text().slice(0, 200)));
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 200)));
  await page.goto('http://localhost:5000/', { waitUntil: 'networkidle', timeout: 180000 });
  for (let i = 1; i <= 12; i++) {
    await page.waitForTimeout(5000);
    const s = await page.evaluate(() => ({
      url: location.href,
      title: document.title,
      hasFlutter: !!document.querySelector('flutter-view,flt-glass-pane,flt-scene-host'),
      semantics: document.querySelectorAll('flt-semantics').length,
      scripts: [...document.scripts].map((x) => x.src).filter(Boolean),
      body: (document.body?.innerText || '').slice(0, 300),
    }));
    console.log(`t=${i * 5}s`, JSON.stringify(s));
    if (s.hasFlutter || s.semantics > 3) break;
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
