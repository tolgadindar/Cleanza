/**
 * Invoke ensureIyzicoSubMerchant once via Flutter UI (no page.evaluate callables).
 * Prints only sanitized verdict fields — never secret or subMerchantKey values.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');
const { chromium } = require('../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const DEBUG_PORTS = (process.env.CLEANZA_CHROME_DEBUG_PORT || '58464,64579').split(',');
const SUPERTEST_EMAIL = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const SUPERTEST_PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';

async function accessToken() {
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

function requestJson(method, url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = body ? JSON.stringify(body) : null;
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method,
        headers: {
          ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : null, raw });
          } catch (_) {
            resolve({ status: res.statusCode, body: raw, raw });
          }
        });
      },
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function connectPage() {
  for (const port of DEBUG_PORTS) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port.trim()}`, { timeout: 15000 });
      const page = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p.url().includes('localhost:5000'));
      if (page) return { browser, page, port: port.trim() };
      await browser.close().catch(() => {});
    } catch (_) {}
  }
  throw new Error('localhost:5000 tab missing');
}

async function clickText(page, value) {
  await page.getByText(value, { exact: false }).first().click({ timeout: 15000 });
}

async function loginSupertestProvider(page) {
  let body = await page.locator('body').innerText();
  if (/Hesabından çıkış yapmak istediğine emin misin/i.test(body)) {
    const confirmButtons = page.getByRole('button', { name: 'Çıkış Yap' });
    if (await confirmButtons.count()) {
      await confirmButtons.last().click({ timeout: 10000, force: true });
      await page.waitForTimeout(8000);
    }
    body = await page.locator('body').innerText();
  }

  if (!/USTA \/ KEŞİF OPERATÖRÜ GİRİŞİ/i.test(body)) {
    if (/#\/crm\//.test(page.url()) || /Admin|Çıkış|Global arama/i.test(body)) {
      const logoutCandidates = [
        page.getByRole('button', { name: 'Çıkış' }),
        page.locator('[aria-label="Çıkış"]'),
        page.getByText('Çıkış', { exact: true }),
      ];
      for (const candidate of logoutCandidates) {
        if (await candidate.count()) {
          await candidate.first().click({ timeout: 15000, force: true });
          break;
        }
      }
      await page.waitForTimeout(2000);
      const dialogVisible = /Hesabından çıkış yapmak istediğine emin misin/i.test(
        await page.locator('body').innerText(),
      );
      if (dialogVisible) {
        const confirmButtons = page.getByRole('button', { name: 'Çıkış Yap' });
        if (await confirmButtons.count()) {
          await confirmButtons.last().click({ timeout: 10000, force: true });
        }
      }
      const signedOutDeadline = Date.now() + 45000;
      while (Date.now() < signedOutDeadline) {
        const current = await page.locator('body').innerText();
        if (/E-posta|Giriş Yap|Şifre|Hoş geldin/i.test(current) && !/Dashboard|Global arama/i.test(current)) {
          break;
        }
        await page.waitForTimeout(1000);
      }
    }

    if (!/#\/login/.test(page.url())) {
      await page.evaluate(() => {
        window.location.hash = '#/login';
      });
      await page.waitForTimeout(10000);
    }

    const loginBody = await page.locator('body').innerText();
    if (/Devam etmek istediğiniz çalışma alanını seçin/i.test(loginBody)) {
      const providerCard = page.getByText('Usta / Keşif Operatörü', { exact: false });
      if (await providerCard.count()) {
        await providerCard.first().click({ timeout: 15000, force: true });
        await page.waitForTimeout(6000);
      }
    }
  }

  const readyBody = await page.locator('body').innerText();
  if (!/E-posta|Giriş Yap|GİRİŞ YAP|Şifre/i.test(readyBody)) {
    const debugPath = path.resolve(__dirname, '../.tool-results/iyzico-login-debug.txt');
    fs.writeFileSync(debugPath, `${page.url()}\n\n${readyBody.slice(0, 4000)}`);
    throw new Error('Login form not visible after CRM sign-out.');
  }

  await page.mouse.click(720, 480);
  await page.waitForTimeout(1500);
  const emailBox = page.getByRole('textbox', { name: /E-posta/i });
  const passwordBox = page.getByRole('textbox', { name: /Şifre/i });
  if (await emailBox.count()) {
    await emailBox.fill(SUPERTEST_EMAIL, { timeout: 20000 });
  } else {
    await page.keyboard.type(SUPERTEST_EMAIL, { delay: 20 });
  }
  if (await passwordBox.count()) {
    await passwordBox.fill(SUPERTEST_PASSWORD, { timeout: 20000 });
  } else {
    await page.keyboard.press('Tab');
    await page.keyboard.type(SUPERTEST_PASSWORD, { delay: 20 });
  }
  const submit = page
    .getByRole('button', { name: /Giriş Yap/i })
    .or(page.getByText(/^GİRİŞ YAP$/i))
    .or(page.getByText('Giriş Yap', { exact: true }));
  await submit.first().click({ timeout: 20000, force: true });
  await page.waitForURL(/#\/(provider-home|customer-home)(?:\?|$)/, { timeout: 90000 });
  await page.waitForTimeout(8000);

  let nextBody = await page.locator('body').innerText();
  if (/Usta Moduna Geç/i.test(nextBody)) {
    await page.getByText('Usta Moduna Geç', { exact: false }).first().click({ timeout: 15000 });
    await page.waitForTimeout(6000);
  }
}

async function openTaxSettings(page) {
  let body = await page.locator('body').innerText();
  if (/Sandbox ödeme hesabını hazırla/i.test(body)) return;

  const needsProviderLogin =
    /#\/crm\//.test(page.url()) ||
    /Admin|Global arama|Dashboard/i.test(body) ||
    /Devam etmek istediğiniz çalışma alanını seçin/i.test(body) ||
    /USTA \/ KEŞİF OPERATÖRÜ GİRİŞİ/i.test(body) ||
    /#\/customer-home/.test(page.url());

  if (needsProviderLogin) {
    await loginSupertestProvider(page);
    body = await page.locator('body').innerText();
  } else if (!/#\/provider-home/.test(page.url()) && /Profil Sekme 6/i.test(body)) {
    // already authenticated on provider feed
  }

  if (!/#\/provider-home/.test(page.url()) && !/Profil Sekme 6/i.test(body)) {
    await page.evaluate(() => {
      window.location.hash = '#/provider-home';
    });
    await page.waitForTimeout(10000);
    body = await page.locator('body').innerText();
  }

  if (/Usta Moduna Geç/i.test(body)) {
    await page.getByText('Usta Moduna Geç', { exact: false }).first().click({ timeout: 15000, force: true });
    await page.waitForTimeout(6000);
  }

  if (!/Sandbox ödeme hesabını hazırla/i.test(await page.locator('body').innerText())) {
    const profilCandidates = [
      page.getByText(/Profil Sekme 6/i),
      page.locator('[aria-label="Profil"]'),
      page.getByText('Profil', { exact: true }),
      page.locator('flt-semantics').filter({ hasText: /^Profil$/ }),
    ];
    const profilTab = page.getByText('Profil Sekme 6 / 6', { exact: false });
    if (await profilTab.count()) {
      await profilTab.first().click({ timeout: 15000, force: true });
    } else {
      for (const candidate of profilCandidates) {
        if (await candidate.count()) {
          await candidate.last().click({ timeout: 15000, force: true });
          break;
        }
      }
    }
    await page.waitForTimeout(5000);
    for (let i = 0; i < 5; i += 1) {
      await page.mouse.wheel(0, 1400);
      await page.waitForTimeout(800);
    }
  }

  body = await page.locator('body').innerText();
  if (/Vergi ve Ödeme Bilgileri|Sandbox ödeme hesabını hazırla/i.test(body)) return;

  const taxLink = page.getByText('Vergi & Ödeme Bilgileri', { exact: false }).or(
    page.getByText('Vergi ve Ödeme Bilgileri', { exact: false }),
  );
  if (await taxLink.count()) {
    await taxLink.first().click({ timeout: 20000 });
    await page.waitForTimeout(5000);
    return;
  }

  const debugPath = path.resolve(__dirname, '../.tool-results/iyzico-invoke-nav-debug.txt');
  fs.writeFileSync(debugPath, body.slice(0, 4000));
  throw new Error('Vergi & Ödeme Bilgileri entry not found in provider profile.');
}

async function waitForSnack(page, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const body = await page.locator('body').innerText();
    if (/Sandbox ödeme hesabı hazır|hazırlanamadı|Ödeme servisi henüz yapılandırılmadı/i.test(body)) {
      return body;
    }
    await page.waitForTimeout(500);
  }
  return await page.locator('body').innerText();
}

async function readFinancePrivateMeta(token, uid) {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/providerFinancePrivate/${uid}`;
  const res = await requestJson('GET', url, null, { Authorization: `Bearer ${token}` });
  if (res.status !== 200) return { exists: false, status: res.status };
  const fields = res.body?.fields || {};
  return {
    exists: true,
    hasSubMerchantKey: Object.prototype.hasOwnProperty.call(fields, 'subMerchantKey'),
    hasSubMerchantExternalId: Object.prototype.hasOwnProperty.call(fields, 'subMerchantExternalId'),
    environment: fields.environment?.stringValue || null,
    status: fields.status?.stringValue || null,
  };
}

async function readLatestFailureMeta(token, uid) {
  const parentUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/providerFinancePrivate/${uid}:runQuery`;
  const q = {
    structuredQuery: {
      from: [{ collectionId: 'iyzicoSubmerchantFailures' }],
      orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
      limit: 1,
    },
  };
  const res = await requestJson('POST', parentUrl, q, { Authorization: `Bearer ${token}` });
  const doc = (Array.isArray(res.body) ? res.body : []).map((r) => r.document).find(Boolean);
  if (!doc) return null;
  const f = doc.fields || {};
  return {
    httpStatus: f.httpStatus?.integerValue || f.httpStatus?.stringValue || null,
    errorCode: f.errorCode?.stringValue || null,
    errorMessage: f.errorMessage?.stringValue || null,
    conversationId: f.conversationId?.stringValue || null,
    correlationId: f.correlationId?.stringValue || null,
    requestStage: f.requestStage?.stringValue || null,
  };
}

function mapRetryVerdict(report) {
  if (report.financeMeta?.hasSubMerchantKey) return 'SANDBOX_SUBMERCHANT_READY';
  const failure = report.latestFailure || {};
  const code = String(failure.errorCode || '');
  if (/MARKETPLACE|RESTRICT|2005|2006|2007|^1001$/i.test(code)) {
    return 'IYZICO_MARKETPLACE_ACCOUNT_RESTRICTED';
  }
  if (code === '1') return 'IYZICO_SYSTEM_ERROR_PERSISTED';
  return 'IYZICO_SUBMERCHANT_VALIDATION_FAILED';
}

function mapVerdict(report) {
  if (report.uiSuccessSnack && report.financeMeta?.hasSubMerchantKey) return 'SANDBOX_SUBMERCHANT_READY';
  const failure = report.latestFailure || {};
  const code = String(failure.errorCode || '').toUpperCase();
  if (/1000|1001|AUTH|API_KEY|SECRET|UNAUTHORIZED|401/.test(code)) return 'IYZICO_AUTHENTICATION_FAILED';
  if (/MARKETPLACE|RESTRICT|2005|2006|2007/.test(code)) return 'IYZICO_MARKETPLACE_ACCOUNT_RESTRICTED';
  if (report.uiFailureSnack || failure.errorCode) return 'IYZICO_SUBMERCHANT_CREATION_FAILED';
  return 'IYZICO_SUBMERCHANT_CREATION_FAILED';
}

async function countFailureDocs(token, uid) {
  const parentUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/providerFinancePrivate/${uid}:runQuery`;
  const q = { structuredQuery: { from: [{ collectionId: 'iyzicoSubmerchantFailures' }] } };
  const res = await requestJson('POST', parentUrl, q, { Authorization: `Bearer ${token}` });
  return Array.isArray(res.body) ? res.body.filter((r) => r.document).length : 0;
}

async function readFunctionLogs() {
  const raw = execFileSync(
    'cmd.exe',
    ['/d', '/s', '/c', 'firebase.cmd functions:log --only ensureIyzicoSubMerchant --project cleanza-d4662 -n 5'],
    { encoding: 'utf8', windowsHide: true, maxBuffer: 2 * 1024 * 1024 },
  );
  return raw.split('\n').slice(-20).join('\n');
}

async function main() {
  const retryMode = process.env.CLEANZA_IYZICO_RETRY === '1';
  const providerUid = process.env.CLEANZA_PROVIDER_UID || 'VjOazWgiUbXWSvNXZRiLdr8gZIG2';
  const out = path.resolve(
    __dirname,
    retryMode
      ? '../.tool-results/iyzico-submerchant-retry.json'
      : '../.tool-results/iyzico-submerchant-invoke.json',
  );

  if (retryMode) {
    const priorPath = path.resolve(__dirname, '../.tool-results/iyzico-submerchant-invoke.json');
    if (fs.existsSync(priorPath)) {
      const ageMs = Date.now() - fs.statSync(priorPath).mtimeMs;
      if (ageMs < 60000) {
        await new Promise((resolve) => setTimeout(resolve, 60000 - ageMs));
      }
    }
  }

  let preFailureCount = null;
  let preFinanceMeta = null;
  try {
    const token = await accessToken();
    preFinanceMeta = await readFinancePrivateMeta(token, providerUid);
    preFailureCount = await countFailureDocs(token, providerUid);
  } catch (e) {
    preFailureCount = null;
  }

  if (retryMode && preFinanceMeta?.hasSubMerchantKey) {
    const ready = {
      providerUid,
      retryMode: true,
      preFinanceMeta,
      financeMeta: preFinanceMeta,
      skippedInvoke: true,
      verdict: 'SANDBOX_SUBMERCHANT_READY',
    };
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(ready, null, 2));
    console.log(ready.verdict);
    return;
  }

  const { page } = await connectPage();
  await openTaxSettings(page);
  const btn = page.getByRole('button', { name: 'Sandbox ödeme hesabını hazırla' });
  if (!(await btn.count())) throw new Error('Sandbox ödeme hesabını hazırla button not found');
  await btn.click({ timeout: 15000 });
  const after = await waitForSnack(page, 45000);
  const failed = /hazırlanamadı|yapılandırılmadı/i.test(after);
  const success = /Sandbox ödeme hesabı hazır/i.test(after) && !failed;

  const report = {
    providerUid,
    retryMode,
    uiSuccessSnack: success,
    uiFailureSnack: failed,
    preFinanceMeta,
    bodySample: after.slice(0, 1200),
  };

  try {
    const token = await accessToken();
    report.financeMeta = await readFinancePrivateMeta(token, providerUid);
    report.latestFailure = await readLatestFailureMeta(token, providerUid);
    const postFailureCount = await countFailureDocs(token, providerUid);
    report.failureDocCountDelta =
      preFailureCount == null ? null : postFailureCount - preFailureCount;
    report.functionLogTail = await readFunctionLogs();
  } catch (e) {
    report.metadataError = e.message;
  }

  report.verdict = retryMode ? mapRetryVerdict(report) : mapVerdict(report);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(report, null, 2));
  console.log(report.verdict);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
