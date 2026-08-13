/**
 * Phase 12 sandbox E2E via Flutter web UI + in-page Firebase SDK (App Check aware).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

let chromium;
try {
  chromium = require('../../.tooling/playwright/node_modules/playwright').chromium;
} catch (_) {
  chromium = require('playwright').chromium;
}

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const EMAIL = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const DEBUG_PORTS = (process.env.CLEANZA_CHROME_DEBUG_PORT || '58464,64579').split(',');
const OUT = path.resolve(__dirname, '../phase12-live/live-phase12-ui-gate.json');
const FIXTURE_PRIVATE = path.resolve(__dirname, '../phase12-live/fixture-runner.private.json');

function mask(v) {
  const s = String(v || '');
  if (s.length <= 8) return '***';
  return `${s.slice(0, 4)}…${s.slice(-4)}`;
}

function readFirebaseWebConfig() {
  const src = fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8');
  const pick = (key) => src.match(new RegExp(`${key}:\\s*'([^']+)'`))?.[1];
  return {
    apiKey: pick('apiKey'),
    authDomain: pick('authDomain'),
    projectId: pick('projectId'),
    storageBucket: pick('storageBucket'),
    messagingSenderId: pick('messagingSenderId'),
    appId: pick('appId'),
  };
}

async function connectPage() {
  for (const port of DEBUG_PORTS) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port.trim()}`, {
        timeout: 15000,
      });
      const page = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p.url().includes('localhost:5000'));
      if (page) return { browser, page, port: port.trim(), closeOnDone: false };
      await browser.close().catch(() => {});
    } catch (_) {}
  }
  const browser = await chromium.launch({ headless: false, channel: 'chrome' });
  const page = await browser.newPage();
  await page.goto('http://localhost:5000', { waitUntil: 'domcontentloaded', timeout: 180000 });
  return { browser, page, port: 'playwright', closeOnDone: true };
}

async function callInBrowser(page, name, data, email) {
  const config = readFirebaseWebConfig();
  return page.evaluate(
    async ({ name, data, config, region, email }) => {
      const loadScript = (src) =>
        new Promise((resolve, reject) => {
          if (document.querySelector(`script[src="${src}"]`)) return resolve();
          const s = document.createElement('script');
          s.src = src;
          s.onload = () => resolve();
          s.onerror = () => reject(new Error(`script load failed: ${src}`));
          document.head.appendChild(s);
        });
      const base = 'https://www.gstatic.com/firebasejs/10.12.5';
      await loadScript(`${base}/firebase-app-compat.js`);
      await loadScript(`${base}/firebase-auth-compat.js`);
      await loadScript(`${base}/firebase-functions-compat.js`);
      await loadScript(`${base}/firebase-app-check-compat.js`);
      if (!firebase.apps.length) firebase.initializeApp(config);
      if (
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1'
      ) {
        self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      }
      try {
        firebase.appCheck().activate(new firebase.appCheck.ReCaptchaV3Provider('localhost-debug-only'), true);
      } catch (_) {}
      const user = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('auth timeout')), 30000);
        const finish = (u) => {
          clearTimeout(timeout);
          resolve(u);
        };
        const unsub = firebase.auth().onAuthStateChanged((u) => {
          if (u && String(u.email || '').toLowerCase() === email.toLowerCase()) {
            unsub();
            finish(u);
          }
        });
        const current = firebase.auth().currentUser;
        if (current && String(current.email || '').toLowerCase() === email.toLowerCase()) {
          unsub();
          finish(current);
        }
      });
      await user.getIdToken(true);
      const result = await firebase.app().functions(region).httpsCallable(name)(data);
      return result.data;
    },
    { name, data, config, region: REGION, email },
  );
}

async function enableFlutterAccessibility(page) {
  return page.evaluate(() => {
    const el = document.querySelector(
      'flt-semantics-placeholder[aria-label="Enable accessibility"]',
    );
    if (!el) return false;
    el.click();
    return true;
  });
}

async function typeIntoFlutterInput(page, locator, value) {
  await locator.click({ force: true });
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(value, { delay: 15 });
}

async function loginSuperTest(page) {
  const body = await page.locator('body').innerText();
  if (/İşlerim|customer-home|Ödeme|Test Rolünü/i.test(body) && !/GİRİŞ YAP|MÜŞTERİ GİRİŞİ/i.test(body)) {
    return;
  }
  if (!page.url().includes('localhost:5000')) {
    await page.goto('http://localhost:5000', { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForTimeout(4000);
  }
  await enableFlutterAccessibility(page);
  if (!/#\/login/.test(page.url())) {
    await page.evaluate(() => {
      window.location.hash = '#/login';
    });
    await page.waitForTimeout(5000);
  }
  const buttons = page.locator('flt-semantics[role="button"]');
  if (await buttons.count()) {
    await buttons.nth(0).click({ force: true });
    await page.waitForTimeout(3000);
  }
  await page.waitForSelector('input', { timeout: 30000 }).catch(() => {});
  const emailInput = page.locator('input[aria-label*="posta"], input[type="text"]').first();
  const passInput = page.locator('input[type="password"]').first();
  if (await emailInput.count()) await typeIntoFlutterInput(page, emailInput, EMAIL);
  if (await passInput.count()) await typeIntoFlutterInput(page, passInput, PASSWORD);
  const submit = page.locator('flt-semantics[role="button"]').filter({ hasText: /GİRİŞ YAP/i });
  if (await submit.count()) {
    await submit.first().click({ force: true });
  } else {
    await page.getByText(/GİRİŞ YAP/i).first().click({ force: true });
  }
  await page.waitForFunction(
    () => {
      const t = document.body?.innerText || '';
      return !/MÜŞTERİ GİRİŞİ|GİRİŞ YAP|E-posta adresi gerekli|Şifre gerekli/i.test(t);
    },
    { timeout: 60000 },
  ).catch(() => {});
  await page.waitForTimeout(5000);
}

async function readJobFields(page, jobId) {
  const config = readFirebaseWebConfig();
  return page.evaluate(
    async ({ jobId, config }) => {
      const loadScript = (src) =>
        new Promise((resolve, reject) => {
          if (document.querySelector(`script[src="${src}"]`)) return resolve();
          const s = document.createElement('script');
          s.src = src;
          s.onload = () => resolve();
          s.onerror = () => reject(new Error(`script load failed: ${src}`));
          document.head.appendChild(s);
        });
      await loadScript('https://www.gstatic.com/firebasejs/10.12.5/firebase-app-compat.js');
      await loadScript('https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore-compat.js');
      if (!firebase.apps.length) firebase.initializeApp(config);
      const token = await firebase.auth().currentUser.getIdToken();
      const snap = await firebase.firestore().collection('jobs').doc(jobId).get();
      if (!snap.exists) return null;
      return snap.data();
    },
    { jobId, config },
  );
}

async function main() {
  const report = {
    startedAt: new Date().toISOString(),
    steps: [],
    pass: false,
    appCheck: { debugTokenSeen: false, harmlessCallableOk: false },
  };
  const step = (s, extra = {}) => report.steps.push({ at: new Date().toISOString(), step: s, ...extra });

  let debugTokenSeen = false;
  const { browser, page, closeOnDone } = await connectPage();
  page.on('console', (msg) => {
    if (/app check debug token/i.test(msg.text())) debugTokenSeen = true;
  });
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(15000);
  report.appCheck.debugTokenSeen = debugTokenSeen;
  step('appcheck_probe', { debugTokenSeen });

  if (!fs.existsSync(FIXTURE_PRIVATE)) {
    throw new Error('fixture-runner.private.json missing — run phase12_find_fixture.js');
  }
  const fixture = JSON.parse(fs.readFileSync(FIXTURE_PRIVATE, 'utf8'));
  report.fixture = {
    jobId: mask(fixture.jobId),
    offerId: mask(fixture.offerId),
    testRunId: mask(fixture.testRunId),
    providerUid: mask(fixture.providerUid),
  };

  try {
    try {
      await callInBrowser(page, 'retrieveIyzicoPaymentStatus', {
        paymentIntentId: `iyz_${fixture.jobId}_${fixture.offerId}`,
      }, EMAIL);
      report.appCheck.harmlessCallableOk = true;
      step('appcheck_callable_ok');
    } catch (e) {
      const msg = String(e.message || e);
      report.appCheck.harmlessCallableError = msg.slice(0, 200);
      if (/UNAUTHENTICATED|app check|403/i.test(msg)) {
        report.stopReason = 'APP_CHECK_NOT_REGISTERED';
        throw new Error('APP_CHECK_NOT_REGISTERED');
      }
      if (!/not-found|NOT_FOUND/i.test(msg)) throw e;
      report.appCheck.harmlessCallableOk = true;
      step('appcheck_callable_ok_not_found_expected');
    }

    step('customer_login');
  await loginSuperTest(page);
  await page.evaluate(() => {
    window.location.hash = '#/customer-home';
  });
  await page.waitForTimeout(6000);

  step('open_my_jobs');
  const jobsTab = page.getByText('İşlerim', { exact: false });
  if (await jobsTab.count()) await jobsTab.first().click({ timeout: 15000, force: true });
  await page.waitForTimeout(5000);

  step('open_job_detail_via_title');
  const jobCard = page.getByText('Phase 12 iyzico Sandbox Gate', { exact: false });
  if (!(await jobCard.count())) throw new Error('fixture job not visible in customer workspace');
  await jobCard.first().click({ timeout: 20000, force: true });
  await page.waitForTimeout(6000);

  step('navigate_payment_pending');
  const payRouteBtn = page.getByText('Ödeme Ekranına Git', { exact: false });
  if (!(await payRouteBtn.count())) throw new Error('Ödeme Ekranına Git missing');
  await payRouteBtn.first().click({ timeout: 20000, force: true });
  await page.waitForTimeout(6000);

  step('iyzico_checkout_visible');
  const iyzicoBtn = page.getByRole('button', { name: /iyzico ile Öde/i });
  if (!(await iyzicoBtn.count())) throw new Error('iyzico ile Öde not visible');
  report.navigationPath =
    'customer-home → İşlerim → job detail → Ödeme Ekranına Git → PaymentPendingScreen';

  step('trigger_checkout');
  const popupPromise = page.context().waitForEvent('page', { timeout: 25000 }).catch(() => null);
  await iyzicoBtn.first().click({ timeout: 20000, force: true });
  const popup = await popupPromise;
  const payPage = popup || page;
  await payPage.waitForTimeout(8000);
  report.checkout = { externalPageOpened: !!popup };

  step('complete_sandbox_payment');
  const card = payPage.locator('input[name="cardNumber"], #cardNumber').first();
  if (await card.count()) {
    await card.fill('5528790000000008');
    const exp = payPage.locator('input[name="expireMonth"], #expireMonth').first();
    if (await exp.count()) await exp.fill('12');
    const year = payPage.locator('input[name="expireYear"], #expireYear').first();
    if (await year.count()) await year.fill('2030');
    const cvc = payPage.locator('input[name="cvc"], #cvc').first();
    if (await cvc.count()) await cvc.fill('123');
    const paySubmit = payPage.getByRole('button', { name: /Öde|Pay|Complete/i }).first();
    if (await paySubmit.count()) await paySubmit.click({ timeout: 30000 });
  }
  await page.waitForTimeout(30000);

  step('verify_paid_held');
  const job = await readJobFields(page, fixture.jobId);
  const paymentIntentId = `iyz_${fixture.jobId}_${fixture.offerId}`;
  const status = await callInBrowser(
    page,
    'retrieveIyzicoPaymentStatus',
    { paymentIntentId },
    EMAIL,
  );
  report.linkage = {
    jobPaymentProvider: job?.paymentProvider || null,
    jobPaymentState: job?.paymentState || null,
    jobPaymentIntentId: mask(job?.paymentIntentId),
    paymentState: status?.state || null,
    offerMatch: job?.acceptedOfferId === fixture.offerId,
    providerMatch: job?.acceptedProviderId === fixture.providerUid,
  };
  if (
    job?.paymentProvider !== 'iyzico' ||
    job?.paymentIntentId !== paymentIntentId ||
    job?.paymentState !== 'paid_held' ||
    status?.state !== 'paid_held'
  ) {
    throw new Error('paid_held linkage failed');
  }

  step('early_release_rejected');
  try {
    await callInBrowser(
      page,
      'approveIyzicoProviderRelease',
      { paymentIntentId, jobId: fixture.jobId },
      EMAIL,
    );
    report.earlyReleaseBlocked = false;
  } catch (e) {
    report.earlyReleaseBlocked = true;
    report.earlyReleaseError = String(e.message).slice(0, 160);
  }

  step('status_retrieve_idempotent');
  const status1 = await callInBrowser(page, 'retrieveIyzicoPaymentStatus', { paymentIntentId }, EMAIL);
  const status2 = await callInBrowser(page, 'retrieveIyzicoPaymentStatus', { paymentIntentId }, EMAIL);
  report.statusPoll = {
    state1: status1?.state || null,
    state2: status2?.state || null,
    idempotent: status1?.state === status2?.state,
  };

  step('provider_workflow_ui');
  await page.evaluate(() => {
    window.location.hash = '#/provider-home';
  });
  await page.waitForTimeout(6000);
  const providerJob = page.getByText('Phase 12 iyzico Sandbox Gate', { exact: false });
  if (await providerJob.count()) await providerJob.first().click({ timeout: 20000, force: true });
  await page.waitForTimeout(5000);
  const finishBtn = page.getByRole('button', { name: /İşi Tamamla|İş tamamlandı/i });
  if (await finishBtn.count()) await finishBtn.first().click({ timeout: 20000, force: true });
  await page.waitForTimeout(8000);

  step('customer_otp_closure_ui');
  await page.evaluate(() => {
    window.location.hash = '#/customer-home';
  });
  await page.waitForTimeout(6000);
  const jobsTab2 = page.getByText('İşlerim', { exact: false });
  if (await jobsTab2.count()) await jobsTab2.first().click({ timeout: 15000, force: true });
  await page.waitForTimeout(4000);
  if (await providerJob.count()) await providerJob.first().click({ timeout: 20000, force: true });
  await page.waitForTimeout(5000);
  const otpBtn = page.getByRole('button', { name: /OTP ile onayla/i });
  if (await otpBtn.count()) await otpBtn.first().click({ timeout: 20000, force: true });
  await page.waitForTimeout(3000);
  const otpField = page.getByRole('textbox').filter({ hasText: '' }).first();
  if (await otpField.count()) await otpField.fill('123456');
  const otpSubmit = page.getByRole('button', { name: /Onayla|Tamamla/i });
  if (await otpSubmit.count()) await otpSubmit.first().click({ timeout: 20000, force: true });
  await page.waitForTimeout(10000);

  step('provider_release_ui');
  await page.evaluate(() => {
    window.location.hash = '#/provider-home';
  });
  await page.waitForTimeout(6000);
  if (await providerJob.count()) await providerJob.first().click({ timeout: 20000, force: true });
  await page.waitForTimeout(5000);
  const releaseBtn = page.getByRole('button', { name: /Ödeme Aktarımını Talep Et/i });
  if (!(await releaseBtn.count())) throw new Error('provider release button missing');
  await releaseBtn.first().click({ timeout: 30000, force: true });
  await page.waitForTimeout(15000);

  const payAfter = await callInBrowser(page, 'retrieveIyzicoPaymentStatus', { paymentIntentId }, EMAIL);
  const jobAfter = await readJobFields(page, fixture.jobId);
  report.release = {
    paymentState: payAfter?.state || null,
    jobPaymentState: jobAfter?.paymentState || null,
  };

  step('duplicate_release_idempotent');
  if (await releaseBtn.count()) await releaseBtn.first().click({ timeout: 30000, force: true });
  await page.waitForTimeout(8000);
  const payDup = await callInBrowser(page, 'retrieveIyzicoPaymentStatus', { paymentIntentId }, EMAIL);
  report.release.duplicateState = payDup?.state || null;
  report.release.duplicateIdempotent = payDup?.state === 'provider_release_approved';

  report.pass =
    report.earlyReleaseBlocked === true &&
    report.linkage?.offerMatch === true &&
    report.release.paymentState === 'provider_release_approved' &&
    report.release.duplicateIdempotent === true;
  report.stopReason = report.pass ? null : 'gate_assertions_incomplete';
  } catch (e) {
    report.stopReason = String(e.message || e).slice(0, 300);
    report.pass = false;
  }

  report.completedAt = new Date().toISOString();
  if (closeOnDone) await browser.close().catch(() => {});
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(report.pass ? 'PHASE12_UI_GATE_PASS' : `PHASE12_UI_GATE_FAIL:${report.stopReason}`);
  process.exit(report.pass ? 0 : 1);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
