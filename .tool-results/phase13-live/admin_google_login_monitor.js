/** Monitor post-Google-auth admin login evidence on managed Chrome. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const DEBUG_PORT = process.env.CLEANZA_CHROME_DEBUG_PORT || '64579';
const ADMIN_UID = '43Dzs7UYFZSdFgLlXuq2n7CM39k1';
const STALE_UID = 'VjOazWgiUbXWSvNXZRiLdr8gZIG2';
const WAIT_MS = Number(process.env.CLEANZA_WAIT_FOR_USER_MS || 180000);
const OUT = path.resolve(__dirname);

async function main() {
  const evidence = {
    scenario: 'phase13_admin_google_login_monitor',
    startedAt: new Date().toISOString(),
    debugPort: DEBUG_PORT,
    consoleLogs: [],
    legalAcceptanceQueries: [],
    crossUidQueries: [],
    authUidMentions: [],
    permissionErrors: [],
    pass: false,
  };

  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${DEBUG_PORT}`, { timeout: 60000 });
  const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
  if (!page) throw new Error('Cleanza page missing');

  page.on('console', (msg) => {
    const text = msg.text();
    evidence.consoleLogs.push(text);
    if (text.includes('authUid=') || text.includes('[StaffRouting]') || text.includes('[AuthRouteGuard]')) {
      evidence.authUidMentions.push(text);
    }
    if (text.includes('CrossUidLegalAcceptanceQueryException')) {
      evidence.crossUidQueries.push(text);
    }
    if (/permission-denied|Missing or insufficient permissions/i.test(text)) {
      evidence.permissionErrors.push(text);
    }
  });
  page.on('request', (req) => {
    const url = req.url();
    if (url.includes('legalAcceptances')) {
      evidence.legalAcceptanceQueries.push({ method: req.method(), url });
    }
  });

  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline) {
    await page.waitForTimeout(3000);
    const body = ((await page.locator('body').innerText().catch(() => '')) || '').slice(0, 8000);
    evidence.finalUrl = page.url();
    evidence.finalBody = body;

    const latestAuthUid = [...evidence.authUidMentions]
      .reverse()
      .map((l) => l.match(/authUid=([A-Za-z0-9]+)/))
      .find(Boolean);
    evidence.firebaseAuthUid = latestAuthUid ? latestAuthUid[1] : null;

    const reachedCrm =
      /Komuta|CRM|Admin|Komuta Merkezi/i.test(body) ||
      /\/crm\//.test(page.url()) ||
      evidence.consoleLogs.some((l) => /post-login routes to CRM|canAccessCrm=true/i.test(l));

    const staleLegal = evidence.legalAcceptanceQueries.some((q) => q.url.includes(STALE_UID));
    if (evidence.firebaseAuthUid === ADMIN_UID && reachedCrm && !staleLegal && evidence.crossUidQueries.length === 0) {
      evidence.pass = true;
      break;
    }
    if (/engellendi|permission|yetersiz/i.test(body)) {
      evidence.blockedBody = body.slice(0, 500);
      break;
    }
  }

  evidence.staleUidInLegalQuery = evidence.legalAcceptanceQueries.some((q) => q.url.includes(STALE_UID));
  evidence.adminNavigation =
    /Komuta|CRM|Admin/i.test(evidence.finalBody || '') || /\/crm\//.test(evidence.finalUrl || '');
  evidence.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(OUT, 'admin-google-login-monitor.json'), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence, null, 2));
  process.exit(evidence.pass ? 0 : 2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
