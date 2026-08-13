const fs = require('fs');
const path = require('path');
const { chromium } = require('../.tooling/playwright/node_modules/playwright');

async function main() {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:58464', { timeout: 15000 });
  const page = browser
    .contexts()
    .flatMap((c) => c.pages())
    .find((p) => p.url().includes('localhost:5000'));
  if (!page) throw new Error('page missing');
  const body = await page.locator('body').innerText();
  const out = {
    url: page.url(),
    body: body.slice(0, 5000),
    hasTaxLink: /Vergi .*Ödeme Bilgileri/i.test(body),
    hasSandboxBtn: /Sandbox ödeme hesabını hazırla/i.test(body),
    hasProfil: /Profil/i.test(body),
    hasCrm: /Komuta Merkezi|Provider Map|Acil Gönderim/i.test(body),
  };
  fs.writeFileSync(
    path.resolve(__dirname, '../.tool-results/iyzico-page-probe.json'),
    JSON.stringify(out, null, 2),
  );
  console.log(JSON.stringify({ url: out.url, hasTaxLink: out.hasTaxLink, hasSandboxBtn: out.hasSandboxBtn, hasCrm: out.hasCrm }, null, 2));
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
