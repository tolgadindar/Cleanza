/**
 * Phase 13 emergency live probe from current ranking sheet (UI already open).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const TEST_RUN = 'AeZFpUZSoFhXpJxG0pWG';
const IDS = {
  provPrimary: 'p13prov_pri',
  provBackup1: 'p13prov_b1',
  provBackup2: 'p13prov_b2',
  provFullCap: 'p13prov_full',
  jobEmergency: 'p13job_emrg',
};
const OUT = path.resolve(__dirname, '../../.tool-results/phase13-live');

async function firebaseCliAccessToken() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('Firebase CLI refresh token unavailable.');
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  const refreshed = await firebaseAuth.getAccessToken(refreshToken, []);
  return refreshed.access_token;
}

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https.get({ hostname: u.hostname, path: u.pathname + u.search, headers }, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(raw) });
        } catch (_) {
          resolve({ status: res.statusCode, body: raw });
        }
      });
    }).on('error', reject);
  });
}

async function readInvitation(token, id) {
  return getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/emergencyAdminInvitations/${id}`,
    { Authorization: `Bearer ${token}` },
  );
}

async function main() {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:64579', { timeout: 15000 });
  const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
  if (!page) throw new Error('localhost:5000 tab missing');

  const bodyBefore = await page.locator('body').innerText();
  const report = {
    testRunId: TEST_RUN,
    checks: {
      rankingVisible: /Acil sevk sıralaması|Davet et/i.test(bodyBefore),
      threeCandidates: (bodyBefore.match(/Davet et/g) || []).length >= 3,
      fullCapacityAbsentFromRanking: !/P13 Full Capacity/i.test(bodyBefore),
      privateAddressExposure: !/PHASE13_PRIVATE_HOME|PRIVATE_HOME_SHOULD_NOT_LEAK/i.test(bodyBefore),
    },
    bodyBefore: bodyBefore.slice(0, 1500),
  };

  const inviteButtons = page.getByRole('button', { name: 'Davet et' });
  const inviteCount = await inviteButtons.count();
  report.checks.inviteButtonCount = inviteCount;

  if (inviteCount > 0) {
    await inviteButtons.first().click({ timeout: 10000 });
    await page.waitForTimeout(6000);
    const afterInvite = await page.locator('body').innerText();
    report.checks.emergencyInvitationSnack =
      /Acil davet gönderildi|gönderildi/i.test(afterInvite);
    report.checks.invitationErrorSnack =
      /yinelenemedi|artık uygun değil|alınamadı/i.test(afterInvite);
    report.bodyAfterInvite = afterInvite.slice(0, 1500);

    const token = await firebaseCliAccessToken();
    const invitationId = `${IDS.jobEmergency}_${IDS.provPrimary}`;
    const doc = await readInvitation(token, invitationId);
    report.checks.invitationDocExists = doc.status === 200;
    report.checks.invitationDocMissing = doc.status === 404;

    await inviteButtons.first().click({ timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(5000);
    const afterDup = await page.locator('body').innerText();
    report.checks.duplicateDenialSnack =
      /yinelenemedi|daha önce|artık uygun değil/i.test(afterDup);
    report.bodyAfterDup = afterDup.slice(0, 1500);
  }

  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'emergency-ui-live-gate.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
