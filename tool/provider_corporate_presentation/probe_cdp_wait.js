const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
const { bootstrapAppCheck, closeTokenServer } = require('./bootstrap_playwright');

const BASE = 'http://localhost:5000';
const CDP_PORT = 9334;
const PROFILE = path.resolve(__dirname, '../../.tool-results/provider-corporate-presentation/.chrome-capture-profile2');

function findChrome() {
  const c = path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe');
  if (fs.existsSync(c)) return c;
  throw new Error('Chrome not found');
}

(async () => {
  fs.mkdirSync(PROFILE, { recursive: true });
  spawn(findChrome(), [
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${PROFILE}`,
    '--no-first-run',
    '--window-size=1280,900',
    `${BASE}/`,
  ], { detached: true, stdio: 'ignore' }).unref();

  for (let i = 0; i < 60; i++) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${CDP_PORT}`, { timeout: 2000 });
      const page = browser.contexts()[0].pages()[0];
      await bootstrapAppCheck(page, BASE);
      for (const wait of [10000, 20000, 30000, 45000]) {
        await page.waitForTimeout(wait);
        const state = await page.evaluate(() => ({
          url: location.href,
          hasFlutter: !!document.querySelector('flutter-view,flt-glass-pane,flt-scene-host'),
          bodyLen: (document.body?.innerText || '').length,
          semantics: document.querySelectorAll('flt-semantics').length,
          title: document.title,
        }));
        console.log(`wait=${wait}`, JSON.stringify(state));
        if (state.hasFlutter || state.semantics > 5) {
          await page.screenshot({ path: '.tool-results/provider-corporate-presentation/screenshots/_probe-cdp-wait.png', fullPage: true });
          const size = fs.statSync('.tool-results/provider-corporate-presentation/screenshots/_probe-cdp-wait.png').size;
          console.log('CAPTURED', size);
          await browser.close();
          closeTokenServer();
          return;
        }
      }
      await browser.close();
      break;
    } catch (_) {
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  closeTokenServer();
  throw new Error('Flutter never rendered');
})().catch((e) => { console.error(e); process.exit(1); });
