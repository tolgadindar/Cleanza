/** Post-admin-selection live evidence capture. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const ADMIN_UID = '43Dzs7UYFZSdFgLlXuq2n7CM39k1';
const STALE_UID = 'VjOazWgiUbXWSvNXZRiLdr8gZIG2';
const OUT = path.resolve(__dirname);

async function probePort(port) {
  try {
    const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 15000 });
    const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
    if (!page) return null;
    const body = ((await page.locator('body').innerText().catch(() => '')) || '').slice(0, 8000);
    const sem = (await page.locator('flt-semantics').allTextContents().catch(() => [])).join(' ').slice(0, 4000);
    return { port, url: page.url(), body, sem, pages: page.context().pages().map((p) => p.url()) };
  } catch {
    return null;
  }
}

async function main() {
  const ports = (process.env.CLEANZA_CHROME_DEBUG_PORT || '64579,49317,62823').split(',');
  const probes = [];
  for (const port of ports) {
    const p = await probePort(port.trim());
    if (p) probes.push(p);
  }
  const evidence = {
    capturedAt: new Date().toISOString(),
    probes,
    adminUidSeen: probes.some((p) => p.body.includes(ADMIN_UID) || p.sem.includes(ADMIN_UID) || p.url.includes(ADMIN_UID)),
    staleUidSeen: probes.some((p) => p.body.includes(STALE_UID) || p.sem.includes(STALE_UID)),
    crmNavigation: probes.some((p) => /Komuta|CRM|Admin|Komuta Merkezi|\/crm\//i.test(`${p.url} ${p.body} ${p.sem}`)),
    permissionError: probes.some((p) => /engellendi|permission|yetersiz|Missing or insufficient/i.test(p.body)),
  };
  const shot = path.join(OUT, 'phase13-after-admin-selected.png');
  if (probes[0]) {
    const browser = await chromium.connectOverCDP(`http://127.0.0.1:${probes[0].port}`, { timeout: 15000 });
    const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
    if (page) await page.screenshot({ path: shot, fullPage: false });
    evidence.screenshot = shot;
  }
  fs.writeFileSync(path.join(OUT, 'admin-selected-evidence.json'), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
