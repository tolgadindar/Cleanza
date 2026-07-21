/** Read-only probe for the single Flutter-managed Chrome page. */
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

async function main() {
  const port = process.env.CLEANZA_CHROME_DEBUG_PORT;
  if (!port) throw new Error('CLEANZA_CHROME_DEBUG_PORT is required');
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const pages = browser.contexts().flatMap((context) => context.pages());
  const result = [];
  for (const page of pages) {
    result.push({
      url: page.url(),
      title: await page.title(),
      body: ((await page.locator('body').innerText().catch(() => '')) || '').slice(0, 6000),
      semantics: await page.locator('flt-semantics').allTextContents().catch(() => []),
      inputs: await page.locator('input, textarea').evaluateAll((nodes) =>
        nodes.map((node) => ({
          tag: node.tagName,
          type: node.getAttribute('type'),
          placeholder: node.getAttribute('placeholder'),
          ariaLabel: node.getAttribute('aria-label'),
          value: node.value,
        })),
      ),
    });
  }
  console.log(JSON.stringify(result, null, 2));
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
