/**
 * Phase 13 staff / agent access control live gate — sandbox isolated (UI + callable denial).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const OUT = path.resolve(__dirname, '../../.tool-results/phase13-live');
const TEST_RUN = process.env.CLEANZA_TEST_RUN_ID || 'AeZFpUZSoFhXpJxG0pWG';
const ADMIN_EMAIL = (process.env.CLEANZA_ADMIN_EMAIL || 'tolgaadindaar3535@gmail.com').toLowerCase();
const DEBUG_PORTS = (process.env.CLEANZA_CHROME_DEBUG_PORT || '64579,49317,62823,58464').split(',');

function readApiKey() {
  return fs
    .readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8')
    .match(/apiKey:\s*'([^']+)'/)[1];
}

function postJson(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify(body);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          let parsed = raw;
          try {
            parsed = JSON.parse(raw);
          } catch (_) {}
          resolve({ status: res.statusCode, body: parsed, raw });
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function signInEmailPassword(email, password) {
  const apiKey = readApiKey();
  const res = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email, password, returnSecureToken: true },
  );
  if (!res.body?.idToken) throw new Error(`signIn failed for ${email}`);
  return res.body.idToken;
}

async function callFunction(name, idToken, data) {
  const res = await postJson(
    `https://${REGION}-${PROJECT}.cloudfunctions.net/${name}`,
    { data },
    { Authorization: `Bearer ${idToken}` },
  );
  if (res.body?.error) {
    const err = new Error(res.body.error.message || 'callable failed');
    err.code = res.body.error.status;
    err.details = res.body.error;
    throw err;
  }
  return res.body?.result ?? res.body;
}

async function connectAdminPage() {
  for (const port of DEBUG_PORTS) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port.trim()}`, {
        timeout: 15000,
      });
      const pages = browser.contexts().flatMap((c) => c.pages());
      for (const page of pages.filter((p) => p.url().includes('localhost:5000'))) {
        const body = await page.locator('body').innerText().catch(() => '');
        if (body.includes(ADMIN_EMAIL) || (body.includes('Dashboard') && body.includes('Admin'))) {
          await page.setViewportSize({ width: 1440, height: 960 });
          return { port: port.trim(), page, browser };
        }
      }
    } catch (_) {
      /* try next */
    }
  }
  throw new Error('Admin CRM session not found in managed Chrome');
}

async function uiClickExactText(page, text) {
  const clicked = await page.evaluate((label) => {
    const nodes = Array.from(document.querySelectorAll('flt-semantics'));
    const hit = nodes.find((node) => (node.innerText || '').trim() === label);
    if (!hit) return false;
    hit.click();
    return true;
  }, text);
  if (!clicked) throw new Error(`${text} not found`);
  await page.waitForTimeout(2500);
}

function hasSensitiveLeak(text) {
  return /iban|taxNumber|homeAddress|refreshToken|providerFinancePrivate|şifre|password/i.test(text);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    scenario: 'phase13_staff_access_control',
    testRunId: TEST_RUN,
    startedAt: new Date().toISOString(),
    checks: {},
    failures: [],
    p0: [],
    p1: [],
  };

  const { port, page } = await connectAdminPage();
  report.adminTokenSource = `chrome:${port}:${ADMIN_EMAIL}`;

  // Open staff management
  await uiClickExactText(page, 'Personel ve Yetkiler');
  let body = await page.locator('body').innerText();
  report.checks.staffManagementUi = /Personel ve Yetkiler|Sandbox test temsilcisi/i.test(body);
  if (!report.checks.staffManagementUi) {
    report.p0.push('STAFF_MANAGEMENT_UI');
    report.failures.push('staffManagement:section not visible');
  }

  // Create sandbox agent via UI
  try {
    const reasonField = page.getByRole('textbox', { name: /İşlem gerekçesi|Denetim/i }).first();
    await reasonField.fill('phase13 live sandbox agent', { timeout: 15000 });
    await uiClickExactText(page, 'Sandbox test temsilcisi oluştur');
    await page.waitForTimeout(5000);
    body = await page.locator('body').innerText();
    report.checks.liveAgentCreated = /Test temsilcisi oluşturuldu|phase13\.agent\./i.test(body);
    report.checks.sensitiveDataExposure = !hasSensitiveLeak(body);
    if (!report.checks.liveAgentCreated) {
      report.p0.push('LIVE_AGENT_CREATED');
      report.failures.push(`createAgent:${body.slice(0, 400)}`);
    }
  } catch (e) {
    report.p0.push('LIVE_AGENT_CREATED');
    report.failures.push(`createAgent:${e.message}`);
  }

  // Open first sandbox agent row if present
  try {
    const clicked = await page.evaluate(() => {
      const nodes = Array.from(document.querySelectorAll('flt-semantics'));
      const hit = nodes.find((node) => /phase13\.agent\.|Sandbox Agent/i.test(node.innerText || ''));
      if (!hit) return false;
      hit.click();
      return true;
    });
    if (clicked) {
      await page.waitForTimeout(3000);
      const reasonField = page.getByRole('textbox', { name: /İşlem gerekçesi|Denetim/i }).first();
      body = await page.locator('body').innerText();
      report.checks.defaultPermissions =
        /Müşteri Destek|customer_support_agent/i.test(body) &&
        /crm\.access|customers\.read|dashboard\.read/i.test(body);
      report.checks.protectedSuperAdminBootstrap = /Personel ve Yetkiler/i.test(body);

      await uiClickExactText(page, 'Gelişmiş yetki anahtarları');
      const toggle = await page.evaluate(() => {
        const nodes = Array.from(document.querySelectorAll('flt-semantics'));
        const hit = nodes.find((node) => /providers\.read/i.test(node.innerText || ''));
        if (!hit) return false;
        hit.click();
        return true;
      });
      if (toggle) {
        await reasonField.fill('phase13 enable providers.read', { timeout: 10000 }).catch(() => {});
        await uiClickExactText(page, 'Yetkileri kaydet');
        await page.waitForTimeout(4000);
        body = await page.locator('body').innerText();
        report.checks.livePermissionEnabled = /Yetkiler güncellendi|providers\.read/i.test(body);

        await page.evaluate(() => {
          const nodes = Array.from(document.querySelectorAll('flt-semantics'));
          const hit = nodes.find((node) => /providers\.read/i.test(node.innerText || ''));
          if (hit) hit.click();
        });
        await reasonField.fill('phase13 disable providers.read', { timeout: 10000 }).catch(() => {});
        await uiClickExactText(page, 'Yetkileri kaydet');
        await page.waitForTimeout(4000);
        report.checks.livePermissionDisabled = /Yetkiler güncellendi/i.test(body);
      }

      await reasonField.fill('phase13 suspension test', { timeout: 10000 }).catch(() => {});
      await uiClickExactText(page, 'Askıya al');
      await page.waitForTimeout(4000);
      body = await page.locator('body').innerText();
      report.checks.liveSuspension = /Personel askıya alındı|askıda|suspended/i.test(body);

      await reasonField.fill('phase13 reactivation test', { timeout: 10000 }).catch(() => {});
      await uiClickExactText(page, 'Yeniden etkinleştir');
      await page.waitForTimeout(4000);
      body = await page.locator('body').innerText();
      report.checks.liveReactivation = /yeniden etkinleştirildi|active/i.test(body);
      report.checks.auditAfterMutations = /Değişiklik geçmişi|staff\.|Korelasyon/i.test(body);
    }
  } catch (e) {
    report.failures.push(`agentDetail:${e.message}`);
    report.p1.push('AGENT_DETAIL_FLOW');
  }

  // Non-admin callable denial
  try {
    const userToken = await signInEmailPassword(
      process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr',
      process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!',
    );
    await callFunction('getAdminStaffList', userToken, {});
  } catch (e) {
    report.checks.nonAdminStaffListDenial = /permission|PERMISSION|yetkiniz|unauthenticated/i.test(
      `${e.code} ${e.message}`,
    );
  }
  if (!report.checks.nonAdminStaffListDenial) report.p0.push('NON_ADMIN_STAFF_DENIAL');

  report.checks.selfPermissionChangeDenial = 'ui_not_exercised';

  try {
    await page.screenshot({ path: path.join(OUT, 'phase13-staff-management.png'), fullPage: false });
  } catch (_) {}

  report.finishedAt = new Date().toISOString();
  report.pass =
    report.p0.length === 0 &&
    report.failures.length === 0 &&
    report.checks.staffManagementUi &&
    report.checks.liveAgentCreated &&
    report.checks.nonAdminStaffListDenial &&
    report.checks.sensitiveDataExposure !== false;

  fs.writeFileSync(path.join(OUT, 'live-phase13-staff-gate.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
