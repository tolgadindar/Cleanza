/** Phase 13 admin Google login probe — single Flutter-managed Chrome session. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const DEBUG_PORT = process.env.CLEANZA_CHROME_DEBUG_PORT || '62823';
const ADMIN_UID = '43Dzs7UYFZSdFgLlXuq2n7CM39k1';
const STALE_UID = 'VjOazWgiUbXWSvNXZRiLdr8gZIG2';
const OUT = path.resolve(__dirname);
const WAIT_FOR_USER_MS = Number(process.env.CLEANZA_WAIT_FOR_USER_MS || 120000);

async function main() {
  const evidence = {
    scenario: 'phase13_admin_google_login_regression',
    startedAt: new Date().toISOString(),
    debugPort: DEBUG_PORT,
    consoleLogs: [],
    pageErrors: [],
    failedRequests: [],
    legalAcceptanceQueries: [],
    crossUidQueries: [],
    authUidMentions: [],
    staffRoutingLogs: [],
    screenshots: [],
    pass: false,
  };

  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${DEBUG_PORT}`, {
    timeout: 60000,
  });
  const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
  if (!page) throw new Error('Managed Cleanza page not found');

  page.on('console', (msg) => {
    const text = msg.text();
    evidence.consoleLogs.push(text);
    if (text.includes('authUid=') || text.includes('[AuthRouteGuard]') || text.includes('[StaffRouting]')) {
      evidence.authUidMentions.push(text);
    }
    if (text.includes('StaffRouting') || text.includes('canAccessCrm') || text.includes('CRM')) {
      evidence.staffRoutingLogs.push(text);
    }
    if (text.includes('CrossUidLegalAcceptanceQueryException')) {
      evidence.crossUidQueries.push(text);
    }
  });
  page.on('pageerror', (err) => evidence.pageErrors.push(String(err)));
  page.on('requestfailed', (req) => {
    evidence.failedRequests.push({ url: req.url(), error: req.failure()?.errorText || 'failed' });
  });
  page.on('request', (req) => {
    const url = req.url();
    if (url.includes('legalAcceptances')) {
      evidence.legalAcceptanceQueries.push({ method: req.method(), url });
    }
  });

  // Stay in the Flutter-managed SPA; hard reload breaks App Check on localhost.
  await page.waitForTimeout(1500);

  const customerCard = page.getByText('Hizmet talebi oluşturun', { exact: false });
  await customerCard.click({ timeout: 20000 });
  await page.waitForTimeout(3000);

  const shot1 = 'phase13-01-customer-login.png';
  await page.screenshot({ path: path.join(OUT, shot1), fullPage: false });
  evidence.screenshots.push(shot1);

  const googleFrame = page.frameLocator('iframe[src*="accounts.google.com/gsi/button"]').first();
  await googleFrame.locator('div[role="button"], button, div').first().click({ timeout: 20000 });
  evidence.googleButtonClicked = true;

  const deadline = Date.now() + WAIT_FOR_USER_MS;
  let finalBody = '';
  while (Date.now() < deadline) {
    await page.waitForTimeout(3000);
    finalBody = ((await page.locator('body').innerText().catch(() => '')) || '').slice(0, 8000);
    const url = page.url();
    evidence.finalUrl = url;
    evidence.finalBody = finalBody;

    const hasAdminUid = evidence.consoleLogs.some((l) => l.includes(ADMIN_UID));
    const hasStaleInLegalQuery = evidence.legalAcceptanceQueries.some(
      (q) => q.url.includes(STALE_UID) || (q.url.includes('userId=') && !q.url.includes(ADMIN_UID)),
    );
    const reachedCrm =
      finalBody.includes('Komuta') ||
      finalBody.includes('CRM') ||
      finalBody.includes('Admin') ||
      url.includes('/crm/') ||
      evidence.consoleLogs.some((l) => /crm|canAccessCrm=true|post-login routes to CRM/i.test(l));

    if (hasAdminUid && reachedCrm && !hasStaleInLegalQuery && evidence.crossUidQueries.length === 0) {
      evidence.pass = true;
      break;
    }
    if (finalBody.includes('permission') || finalBody.includes('izin') || finalBody.includes('engellendi')) {
      evidence.permissionError = finalBody.slice(0, 500);
      break;
    }
  }

  const shot2 = 'phase13-02-after-google-auth.png';
  await page.screenshot({ path: path.join(OUT, shot2), fullPage: false });
  evidence.screenshots.push(shot2);

  evidence.finishedAt = new Date().toISOString();
  evidence.googleAuth = evidence.consoleLogs.some((l) => /Google|signInWithCredential|GoogleSignIn/i.test(l))
    ? 'LIKELY'
    : 'UNKNOWN';
  evidence.firebaseAuthUid = evidence.consoleLogs
    .map((l) => l.match(/authUid=([A-Za-z0-9]+)/))
    .filter(Boolean)
    .map((m) => m[1])
    .pop() || null;
  evidence.staleUidInLegalQuery = evidence.legalAcceptanceQueries.some((q) => q.url.includes(STALE_UID));
  evidence.adminNavigation = /crm|Komuta|Admin/i.test(evidence.finalBody || '') || /\/crm\//.test(evidence.finalUrl || '');

  fs.writeFileSync(path.join(OUT, 'admin-google-login-probe.json'), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence, null, 2));
  process.exit(evidence.pass ? 0 : 2);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
