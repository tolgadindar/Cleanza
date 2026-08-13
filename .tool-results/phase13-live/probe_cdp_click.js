const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:64579', { timeout: 15000 });
  const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
  await page.setViewportSize({ width: 1440, height: 960 });
  const client = await page.context().newCDPSession(page);
  const { nodes } = await client.send('Accessibility.getFullAXTree');
  const target = nodes.find((n) => n.name?.value === 'Müşteriler Sekme 2 / 11');
  if (!target?.backendDOMNodeId) throw new Error('node not found');
  await client.send('DOM.scrollIntoViewIfNeeded', { backendNodeId: target.backendDOMNodeId });
  await client.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: 40,
    y: 165,
    button: 'left',
    clickCount: 1,
  });
  await client.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: 40,
    y: 165,
    button: 'left',
    clickCount: 1,
  });
  await page.waitForTimeout(4000);
  const body = await page.locator('body').innerText();
  console.log(body.includes('Müşteri adı') ? 'OK' : 'FAIL');
  console.log(body.slice(0, 500));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
