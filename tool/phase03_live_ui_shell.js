/**
 * Minimal Playwright smoke for Phase 03 live (Flutter web).
 * Flutter canvas limits deep interaction; records reachable shell + login affordances.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', '.tool-results', 'phase03-live');
const URL = 'http://localhost:5000';

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const evidence = {
    url: URL,
    openedAt: new Date().toISOString(),
    httpOk: false,
    title: null,
    bodySnippet: null,
    hasLoginOrHomeText: false,
    rawFirebaseErrorVisible: false,
    screenshot: null,
    result: 'FAIL',
  };
  try {
    const res = await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
    evidence.httpOk = res != null && res.status() === 200;
    await page.waitForTimeout(8000);
    evidence.title = await page.title();
    const body = await page.locator('body').innerText().catch(() => '');
    evidence.bodySnippet = (body || '').slice(0, 800);
    const lower = (body || '').toLowerCase();
    evidence.hasLoginOrHomeText =
      lower.includes('giriş') ||
      lower.includes('cleanza') ||
      lower.includes('ana sayfa') ||
      lower.includes('e-posta') ||
      lower.includes('email');
    evidence.rawFirebaseErrorVisible =
      lower.includes('firebase_auth') ||
      lower.includes('cloud_firestore') ||
      lower.includes('stack trace') ||
      lower.includes('permission-denied');
    const shot = path.join(OUT, 'scenario-ui-shell.png');
    await page.screenshot({ path: shot, fullPage: true });
    evidence.screenshot = 'scenario-ui-shell.png';
    evidence.result =
      evidence.httpOk &&
      evidence.hasLoginOrHomeText &&
      !evidence.rawFirebaseErrorVisible
        ? 'PASS_SHELL'
        : 'FAIL';
  } catch (e) {
    evidence.error = String(e.message || e).slice(0, 300);
  } finally {
    await browser.close();
  }
  fs.writeFileSync(
    path.join(OUT, 'scenario-ui-shell.json'),
    JSON.stringify(evidence, null, 2),
  );
  console.log(JSON.stringify(evidence, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
