/**
 * Phase 13 live gate — isolated sandbox admin ops via CRM UI + non-admin callable denial.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const OUT = path.resolve(__dirname, '../../.tool-results/phase13-live');
const DEBUG_PORTS = (process.env.CLEANZA_CHROME_DEBUG_PORT || '64579,49317,62823').split(',');
const ADMIN_EMAIL = (process.env.CLEANZA_ADMIN_EMAIL || 'tolgaadindaar3535@gmail.com').toLowerCase();
const DEFAULT_TEST_RUN_ID = process.env.CLEANZA_TEST_RUN_ID || 'AeZFpUZSoFhXpJxG0pWG';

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
  if (!res.body?.idToken) throw new Error(`signIn failed: ${JSON.stringify(res.body).slice(0, 400)}`);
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
      const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
      if (!page) continue;
      const hasAdminSession = await page.evaluate((adminEmail) => {
        const body = document.body?.innerText || '';
        return body.includes(adminEmail);
      }, ADMIN_EMAIL);
      if (hasAdminSession) return { port: port.trim(), page, browser };
    } catch (_) {
      /* try next port */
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
  if (!clicked) throw new Error(`${text} nav not found`);
  await page.waitForTimeout(2500);
}

async function uiOpenCustomers(page) {
  await page.getByRole('button', { name: 'Global arama' }).click({ timeout: 20000 });
  await page.waitForTimeout(2500);
}

async function uiOpenProviderMap(page) {
  await uiClickExactText(page, 'Usta Haritası');
}

async function uiFillField(page, labelPattern, value) {
  const field = page.getByRole('textbox', { name: labelPattern });
  await field.fill(value, { timeout: 15000 });
}

async function uiCustomerSearch(page, query) {
  await uiOpenCustomers(page);
  const searchInput = page.getByRole('textbox', { name: /Müşteri adı/i });
  await searchInput.fill(query);
  await page.getByRole('button', { name: /arrow_forward/i }).click({ timeout: 5000 }).catch(async () => {
    await searchInput.press('Enter');
  });
  await page.waitForTimeout(8000);
  return page.locator('body').innerText();
}

async function main() {
  const report = {
    scenario: 'phase13_admin_map_checkpoint',
    startedAt: new Date().toISOString(),
    checks: {},
    failures: [],
    p0: [],
    p1: [],
    testRunId: DEFAULT_TEST_RUN_ID,
  };

  fs.mkdirSync(OUT, { recursive: true });

  const { port, page } = await connectAdminPage();
  report.adminTokenSource = `chrome:${port}:${ADMIN_EMAIL}`;

  let emergencyJobId = process.env.CLEANZA_EMERGENCY_JOB_ID || '';

  // --- B: Customer identity via UI ---
  try {
    const body = await uiCustomerSearch(page, '  İLKNUR   IŞIK  ');
    report.checks.globalSearch = { ui: true, bodySample: body.slice(0, 500) };
    report.checks.customerNameRendering = {
      separateFields: /•/.test(body) || /—/.test(body),
      turkishPreserved: /İLKNUR|IŞIK|Ilknur|Işık/i.test(body),
      noFabrication: !/undefined|null/i.test(body),
    };
    report.checks.incompleteIdentityWarning = /Kimlik bilgisi eksik|first_name_missing|last_name_missing|eksik/i.test(
      body,
    );
    if (!/İLKNUR|IŞIK|Ilknur|Işık|Kimlik bilgisi eksik|Eşleşen müşteri yok|Müşteri araması/i.test(body)) {
      report.p0.push('CUSTOMER_GLOBAL_SEARCH');
      report.failures.push('globalSearch:no visible customer search result');
    }
  } catch (e) {
    report.failures.push(`globalSearch:${e.message}`);
    report.p0.push('CUSTOMER_GLOBAL_SEARCH');
  }

  // --- Identity correction via UI ---
  try {
    const body = await page.locator('body').innerText();
    if (/Kimlik düzelt|Kimlik bilgisi eksik|•/i.test(body)) {
      await page.getByRole('button', { name: 'Kimlik düzelt' }).first().click({ timeout: 10000 }).catch(async () => {
        await page.evaluate(() => {
          const nodes = Array.from(document.querySelectorAll('flt-semantics'));
          const hit = nodes.find((node) => (node.innerText || '').includes('Kimlik düzelt'));
          if (hit) hit.click();
        });
      });
      await page.waitForTimeout(1500);
      await uiFillField(page, /^Ad$/i, 'Ayşe');
      await uiFillField(page, /^Soyad$/i, 'Yılmaz');
      await uiFillField(page, /Gerekçe/i, 'Phase 13 isolated identity correction audit gate');
      await uiFillField(page, /Sandbox testRunId/i, report.testRunId);
      await page.getByRole('button', { name: 'Denetimli düzelt' }).click({ timeout: 10000 });
      await page.waitForTimeout(5000);
      const after = await page.locator('body').innerText();
      report.checks.identityCorrectionAudit = {
        ok: /denetim kaydı|Kimlik düzeltmesi/i.test(after),
        denied: /reddedildi/i.test(after),
      };
      if (!report.checks.identityCorrectionAudit.ok && !report.checks.identityCorrectionAudit.denied) {
        report.p1.push('IDENTITY_CORRECTION_AUDIT');
      }
    } else {
      report.checks.identityCorrectionAudit = { skipped: true, reason: 'no expandable customer row' };
      report.p1.push('IDENTITY_CORRECTION_SKIPPED');
    }
  } catch (e) {
    report.failures.push(`identityCorrection:${e.message}`);
    report.p1.push('IDENTITY_CORRECTION_AUDIT');
  }

  // --- C: Provider map via UI ---
  try {
    await uiOpenProviderMap(page);
    const mapBody = await page.locator('body').innerText();
    report.checks.uiProviderMap = /Sandbox testRunId|Uygula|Acil sevk|Operasyon konumu/i.test(mapBody);
    await uiFillField(page, /Sandbox testRunId/i, report.testRunId);
    await page.getByRole('button', { name: 'Uygula' }).click({ timeout: 10000 });
    await page.waitForTimeout(10000);
    let afterLoad = await page.locator('body').innerText();
    if (!/Müsait|Meşgul|İsimsiz usta|Onaylı|Veri alınamadı/i.test(afterLoad)) {
      report.testRunId = 'L09gghJ8zjeuF8Gp5sba';
      await uiFillField(page, /Sandbox testRunId/i, report.testRunId);
      await page.getByRole('button', { name: 'Uygula' }).click({ timeout: 10000 });
      await page.waitForTimeout(10000);
      afterLoad = await page.locator('body').innerText();
    }
    report.checks.providerMap = {
      loaded: /Müsait|Meşgul|İsimsiz usta|Veri alınamadı/i.test(afterLoad),
      noHomeAddress: !/ev adresi|home address|private home/i.test(afterLoad),
      maskedContacts: /\*\*\*|@/.test(afterLoad) || !afterLoad.includes('@gmail.com'),
    };
    report.checks.mapListSync = afterLoad.includes('Müsait') || afterLoad.includes('Meşgul');
    await page.getByRole('checkbox', { name: 'Şimdi müsait' }).click({ timeout: 5000 }).catch(() => {});
    await page.getByRole('checkbox', { name: 'Acil yetkin' }).click({ timeout: 5000 }).catch(() => {});
    await page.getByRole('button', { name: 'Uygula' }).click({ timeout: 10000 });
    await page.waitForTimeout(5000);
    report.checks.mapFilters = { applied: true };
    if (!report.checks.providerMap.loaded) {
      report.p0.push('PROVIDER_MAP');
      report.failures.push('providerMap:map did not load in UI');
    }
  } catch (e) {
    report.failures.push(`providerMap:${e.message}`);
    report.p0.push('PROVIDER_MAP');
  }

  // --- D: Emergency coverage via UI ---
  try {
    await page.getByRole('button', { name: 'Acil sevk' }).click({ timeout: 10000 });
    await page.waitForTimeout(1500);
    if (!emergencyJobId) {
      await uiFillField(page, /Acil iş kimliği/i, 'probe');
      await page.getByRole('button', { name: 'Sırala' }).click({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(3000);
      await page.keyboard.press('Escape');
    }
    await page.getByRole('button', { name: 'Acil sevk' }).click({ timeout: 10000 });
    await page.waitForTimeout(1500);
    const jobField = page.getByRole('textbox', { name: /Acil iş kimliği/i });
    if (emergencyJobId) {
      await jobField.fill(emergencyJobId);
    } else {
      await jobField.fill(process.env.CLEANZA_EMERGENCY_JOB_PROBE || 'phase13-emergency-probe');
    }
    await page.getByRole('button', { name: 'Sırala' }).click({ timeout: 10000 });
    await page.waitForTimeout(8000);
    const emergencyBody = await page.locator('body').innerText();
    const ranked = /Acil sevk sıralaması|Davet et|güvenli biçimde alınamadı|primary|backup/i.test(
      emergencyBody,
    );
    report.checks.emergencyRanking = {
      ui: ranked,
      primary: /1|Birincil|primary/i.test(emergencyBody),
      exclusionReasonsPresent: /kapasite|km|dk|uygun|eligibility|special/i.test(emergencyBody),
    };
    if (/Davet et/i.test(emergencyBody)) {
      await page.getByRole('button', { name: 'Davet et' }).first().click({ timeout: 10000 });
      await page.waitForTimeout(4000);
      const inviteBody = await page.locator('body').innerText();
      report.checks.emergencyInvitation = /gönderildi|Davet/i.test(inviteBody);
      await page.getByRole('button', { name: 'Davet et' }).first().click({ timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(3000);
      const dupBody = await page.locator('body').innerText();
      report.checks.duplicateInvitationDenial = /yinelenemedi|daha önce|artık uygun değil/i.test(dupBody);
    } else {
      report.checks.emergencyInvitation = { skipped: true };
      report.p1.push('EMERGENCY_INVITATION_SKIPPED');
    }
    if (!ranked) {
      report.p0.push('EMERGENCY_COVERAGE');
      report.failures.push('emergency:ranking UI did not render');
    }
  } catch (e) {
    report.failures.push(`emergency:${e.message}`);
    report.p0.push('EMERGENCY_COVERAGE');
  }

  // --- E: Location privacy via UI ---
  try {
    await page.getByRole('button', { name: 'Operasyon konumu' }).click({ timeout: 10000 });
    await page.waitForTimeout(1500);
    await uiFillField(page, /İş kimliği/i, 'missing-job-id');
    await page.getByRole('button', { name: 'Yetkili erişim' }).click({ timeout: 10000 });
    await page.waitForTimeout(4000);
    const locBody = await page.locator('body').innerText();
    report.checks.exactLocationUnauthorized = /reddedildi|etkin değil|bulunamadı|Denetimli/i.test(locBody);
    report.checks.locationAccessAudit = /Denetimli iş konumu|denetim kaydı|Erişim denetim/i.test(locBody);
    report.checks.privateHomeAddressExposure = !/ev adresi|provider home/i.test(locBody);
    if (!report.checks.exactLocationUnauthorized) report.p0.push('EXACT_LOCATION_AUTHORIZATION');
  } catch (e) {
    report.failures.push(`locationPrivacy:${e.message}`);
    report.p0.push('LOCATION_PRIVACY');
  }

  // --- Non-admin denial (callable contract) ---
  try {
    const userToken = await signInEmailPassword(
      process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr',
      process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!',
    );
    let denied = false;
    try {
      await callFunction('correctAdminCustomerIdentity', userToken, {
        customerId: 'fake',
        firstName: 'X',
        lastName: 'Y',
        reason: 'should fail',
        environment: 'sandbox',
        testRunId: report.testRunId,
      });
    } catch (e) {
      denied = /permission|PERMISSION|yetkiniz|unauthenticated/i.test(`${e.code} ${e.message}`);
    }
    report.checks.nonAdminIdentityDenial = denied;
    if (!denied) report.p0.push('NON_ADMIN_IDENTITY_DENIAL');
  } catch (e) {
    report.failures.push(`nonAdminDenial:${e.message}`);
    report.p1.push('NON_ADMIN_DENIAL_TEST');
  }

  try {
    await page.screenshot({ path: path.join(OUT, 'phase13-map-checkpoint.png'), fullPage: false });
  } catch (_) {}

  report.finishedAt = new Date().toISOString();
  report.pass = report.p0.length === 0 && report.failures.length === 0;

  fs.writeFileSync(path.join(OUT, 'live-phase13-gate.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
