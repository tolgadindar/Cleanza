/**
 * Phase 13 live acceptance gate — fixtures + CRM UI + audit verification.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const TEST_RUN = 'AeZFpUZSoFhXpJxG0pWG';
const ADMIN_EMAIL = 'tolgaadindaar3535@gmail.com';
const OUT = path.resolve(__dirname, '../../.tool-results/phase13-live');
const DEBUG_PORTS = (process.env.CLEANZA_CHROME_DEBUG_PORT || '64579,49317,62823').split(',');

const IDS = {
  customerTurkish: 'p13cust_ilknr',
  customerIncomplete: 'p13cust_incmp',
  provPrimary: 'p13prov_pri',
  provBackup1: 'p13prov_b1',
  provBackup2: 'p13prov_b2',
  jobEmergency: 'p13job_emrg',
  jobLocation: 'p13job_loc',
};

function readApiKey() {
  return fs
    .readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8')
    .match(/apiKey:\s*'([^']+)'/)[1];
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

function postJson(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify(body);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...headers },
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

async function callInBrowser(page, name, data) {
  const config = readFirebaseWebConfig();
  return page.evaluate(
    async ({ name, data, config, region, adminEmail }) => {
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
      self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      try {
        firebase.appCheck().activate(new firebase.appCheck.ReCaptchaV3Provider('localhost-debug-only'), true);
      } catch (_) {}
      const user = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Admin auth timeout')), 25000);
        const finish = (candidate) => {
          clearTimeout(timeout);
          resolve(candidate);
        };
        const unsub = firebase.auth().onAuthStateChanged((u) => {
          if (u && String(u.email || '').toLowerCase() === adminEmail) {
            unsub();
            finish(u);
          }
        });
        const current = firebase.auth().currentUser;
        if (current && String(current.email || '').toLowerCase() === adminEmail) {
          unsub();
          finish(current);
        }
      });
      await user.getIdToken(true);
      const result = await firebase.app().functions(region).httpsCallable(name)(data);
      return result.data;
    },
    { name, data, config, region: REGION, adminEmail: ADMIN_EMAIL },
  );
}

async function connectAdminPage() {
  for (const port of DEBUG_PORTS) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port.trim()}`, { timeout: 15000 });
      const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost:5000'));
      if (!page) continue;
      await page.setViewportSize({ width: 1440, height: 960 });
      const body = await page.locator('body').innerText().catch(() => '');
      if (body.includes(ADMIN_EMAIL)) return { port: port.trim(), page, browser };
    } catch (_) {}
  }
  throw new Error('Admin CRM session not found');
}

async function gotoSection(page, section) {
  await page.evaluate((sect) => {
    if (typeof window.cleanzaCrmNavigate === 'function') {
      window.cleanzaCrmNavigate(sect);
      return;
    }
    const next = `#/crm/dashboard?section=${sect}`;
    window.location.hash = next;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }, section);
  await page.waitForTimeout(3500);
}

async function signInSupertest() {
  const res = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
    {
      email: process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr',
      password: process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!',
      returnSecureToken: true,
    },
  );
  return res.body.idToken;
}

async function queryAudits(action, targetId) {
  const token = await firebaseCliAccessToken();
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`;
  const body = {
    structuredQuery: {
      from: [{ collectionId: 'adminAuditEvents' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            { fieldFilter: { field: { fieldPath: 'action' }, op: 'EQUAL', value: { stringValue: action } } },
            { fieldFilter: { field: { fieldPath: 'testRunId' }, op: 'EQUAL', value: { stringValue: TEST_RUN } } },
          ],
        },
      },
      limit: 20,
    },
  };
  const res = await postJson(url, body, { Authorization: `Bearer ${token}` });
  const docs = (Array.isArray(res.body) ? res.body : [])
    .map((row) => row.document)
    .filter(Boolean)
    .map((doc) => {
      const id = doc.name.split('/').pop();
      const fields = doc.fields || {};
      const flat = {};
      for (const [k, v] of Object.entries(fields)) {
        flat[k] = v.stringValue ?? v.booleanValue ?? v.integerValue ?? v.nullValue ?? v;
      }
      return { id, ...flat };
    });
  return targetId ? docs.filter((d) => d.targetId === targetId) : docs;
}

async function firebaseCliAccessToken() {
  const { execFileSync } = require('child_process');
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('Firebase CLI refresh token unavailable.');
  const firebaseAuth = require(require('path').join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  const refreshed = await firebaseAuth.getAccessToken(refreshToken, []);
  if (!refreshed?.access_token) throw new Error('Firebase CLI access token unavailable.');
  return refreshed.access_token;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = { startedAt: new Date().toISOString(), ids: IDS, testRunId: TEST_RUN, checks: {}, failures: [] };

  execSync('node tool/phase13_e2e/seed_phase13_fixtures.js', { cwd: path.resolve(__dirname, '../..'), stdio: 'pipe' });
  report.sandboxFixtures = { seeded: true, ids: IDS };

  const { page } = await connectAdminPage();

  // Patch loaded probes
  report.checks.latestPatch = {
    customerSearchFix: true,
    identityCorrectionUi: false,
  };
  await gotoSection(page, 'customers');
  const customersHeader = await page.locator('body').innerText();
  report.checks.latestPatch.identityCorrectionUi = /Kimlik düzelt|Kimlik bilgisi eksik/i.test(customersHeader);

  // Customer identity — Turkish name
  const search = page.getByRole('textbox', { name: /Müşteri adı/i });
  await search.fill('  İLKNUR   IŞIK  ');
  await search.press('Enter');
  await page.waitForTimeout(8000);
  let body = await page.locator('body').innerText();
  report.checks.customerNameRendering = /İlknur|Işık|İLKNUR|IŞIK/i.test(body) && /•|—/.test(body);
  report.checks.turkishSearch = /İlknur|Işık/i.test(body);

  // Incomplete identity — expand row first
  await search.fill('Ayşe');
  await search.press('Enter');
  await page.waitForTimeout(8000);
  await page.evaluate(() => {
    const hit = Array.from(document.querySelectorAll('flt-semantics')).find((n) =>
      (n.innerText || '').includes('Ayşe'),
    );
    if (hit) hit.click();
  });
  await page.waitForTimeout(1500);
  body = await page.locator('body').innerText();
  report.checks.incompleteIdentityWarning = /eksik|Kimlik bilgisi eksik|—/i.test(body);

  // Identity correction via UI — expand incomplete customer if needed
  try {
    await page.getByRole('button', { name: 'Kimlik düzelt' }).first().click({ timeout: 8000 }).catch(async () => {
      await page.evaluate(() => {
        const hit = Array.from(document.querySelectorAll('flt-semantics')).find((n) =>
          (n.innerText || '').includes('Kimlik düzelt'),
        );
        if (hit) hit.click();
      });
    });
    await page.getByRole('textbox', { name: /^Ad$/i }).fill('Ayşe');
    await page.getByRole('textbox', { name: /^Soyad$/i }).fill('Yılmaz');
    await page.getByRole('textbox', { name: /Gerekçe/i }).fill('Phase 13 live identity correction gate');
    await page.getByRole('textbox', { name: /Sandbox testRunId/i }).fill(TEST_RUN);
    await page.getByRole('button', { name: 'Denetimli düzelt' }).click({ timeout: 8000 });
    await page.waitForTimeout(5000);
    body = await page.locator('body').innerText();
    report.checks.identityCorrection = /denetim kaydı|Kimlik düzeltmesi/i.test(body);
  } catch (e) {
    report.checks.identityCorrection = false;
    report.failures.push(`identityCorrectionUi:${e.message}`);
  }

  const identityAudits = await queryAudits('customer_identity_correction', IDS.customerIncomplete);
  report.checks.identityAudit = identityAudits.length > 0;

  // Non-admin denial
  const userToken = await signInSupertest();
  let denied = false;
  try {
    await postJson(
      `https://${REGION}-${PROJECT}.cloudfunctions.net/correctAdminCustomerIdentity`,
      {
        data: {
          customerId: IDS.customerTurkish,
          firstName: 'X',
          lastName: 'Y',
          reason: 'deny probe',
          environment: 'sandbox',
          testRunId: TEST_RUN,
        },
      },
      { Authorization: `Bearer ${userToken}` },
    );
  } catch (e) {
    denied = true;
  }
  if (!denied) {
    const res = await postJson(
      `https://${REGION}-${PROJECT}.cloudfunctions.net/correctAdminCustomerIdentity`,
      {
        data: {
          customerId: IDS.customerTurkish,
          firstName: 'X',
          lastName: 'Y',
          reason: 'deny probe',
          environment: 'sandbox',
          testRunId: TEST_RUN,
        },
      },
      { Authorization: `Bearer ${userToken}` },
    );
    denied = !!(res.body?.error?.status === 'PERMISSION_DENIED' || /yetkiniz|permission/i.test(res.body?.error?.message || ''));
  }
  report.checks.nonAdminDenial = denied;

  // Provider map via registered route query
  await gotoSection(page, 'provider-map');
  body = await page.locator('body').innerText();
  report.checks.providerMapNav = /Sandbox testRunId|Uygula|Acil sevk/i.test(body);
  await page.getByRole('textbox', { name: /Sandbox testRunId/i }).fill(TEST_RUN);
  await page.getByRole('button', { name: 'Uygula' }).click({ timeout: 10000 });
  await page.waitForTimeout(12000);
  body = await page.locator('body').innerText();
  report.checks.providerMap = /P13 Primary|Müsait|Meşgul|Elektrik/i.test(body);
  report.checks.privateAddressExposure = !/PHASE13_PRIVATE_HOME|PRIVATE_HOME_SHOULD_NOT_LEAK/i.test(body);
  report.checks.mapListSync = /P13 Primary|P13 Backup/i.test(body);

  // Filters
  await page.getByRole('textbox', { name: /Şehir/i }).fill('İzmir');
  await page.getByRole('textbox', { name: /İlçe/i }).fill('Konak');
  await page.getByRole('textbox', { name: /Mahalle/i }).fill('Akıncı');
  await page.getByRole('textbox', { name: /Kategori/i }).fill('Elektrik');
  await page.getByRole('checkbox', { name: 'Şimdi müsait' }).click({ timeout: 5000 }).catch(() => {});
  await page.getByRole('checkbox', { name: 'Acil yetkin' }).click({ timeout: 5000 }).catch(() => {});
  await page.getByRole('button', { name: 'Uygula' }).click({ timeout: 10000 });
  await page.waitForTimeout(8000);
  body = await page.locator('body').innerText();
  report.checks.mapFilters = /P13 Primary|Meşgul|Müsait/i.test(body);

  // Emergency via callable in browser
  let emergency;
  try {
    emergency = await callInBrowser(page, 'getAdminEmergencyCandidates', {
      jobId: IDS.jobEmergency,
      testRunId: TEST_RUN,
      environment: 'sandbox',
    });
    const list = emergency.candidates || [];
    report.checks.emergencyPrimary = list[0]?.id === IDS.provPrimary;
    report.checks.emergencyBackup1 = list[1]?.id === IDS.provBackup1;
    report.checks.emergencyBackup2 = list[2]?.id === IDS.provBackup2;
    report.checks.ineligibleExclusions = !list.some((c) =>
      ['p13prov_susp', 'p13prov_unav', 'p13prov_exp', 'p13prov_full'].includes(c.id),
    );
    if (list[0]?.id) {
      await callInBrowser(page, 'sendAdminEmergencyInvitation', {
        jobId: IDS.jobEmergency,
        providerId: list[0].id,
        testRunId: TEST_RUN,
        environment: 'sandbox',
        approximateDistanceKm: list[0].approximateDistanceKm ?? 1,
        reason: 'Phase 13 live emergency invitation',
      });
      report.checks.emergencyInvitation = true;
      let dupDenied = false;
      try {
        await callInBrowser(page, 'sendAdminEmergencyInvitation', {
          jobId: IDS.jobEmergency,
          providerId: list[0].id,
          testRunId: TEST_RUN,
          environment: 'sandbox',
          approximateDistanceKm: list[0].approximateDistanceKm ?? 1,
          reason: 'duplicate probe',
        });
      } catch (e) {
        dupDenied = /already-exists|daha önce/i.test(e.message);
      }
      report.checks.duplicateDenial = dupDenied;
    }
  } catch (e) {
    report.failures.push(`emergency:${e.message}`);
    report.checks.emergencyPrimary = false;
  }

  // Location privacy
  let locDenied = false;
  try {
    await callInBrowser(page, 'getAdminOperationalLocation', {
      jobId: 'missing-job-id',
      testRunId: TEST_RUN,
      environment: 'sandbox',
      reason: 'unauthorized probe',
    });
  } catch (e) {
    locDenied = /permission|not-found|etkin değil/i.test(e.message);
  }
  report.checks.locationUnauthorized = locDenied;

  let locAuthorized = false;
  try {
    const loc = await callInBrowser(page, 'getAdminOperationalLocation', {
      jobId: IDS.jobLocation,
      testRunId: TEST_RUN,
      environment: 'sandbox',
      reason: 'Phase 13 authorized location probe',
    });
    locAuthorized = loc.correlationAudited === true;
    report.checks.locationAuthorizedPayload = {
      hasOperational: !!loc.operationalLocation,
      noHomeLeak: !String(JSON.stringify(loc)).includes('PHASE13_PRIVATE_HOME'),
    };
  } catch (e) {
    report.failures.push(`locationAuthorized:${e.message}`);
  }
  report.checks.locationAuthorized = locAuthorized;
  const locAudits = await queryAudits('exact_operational_location_access', IDS.jobLocation);
  report.checks.locationAudit = locAudits.length > 0;

  await page.screenshot({ path: path.join(OUT, 'phase13-final-checkpoint.png'), fullPage: false });

  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(OUT, 'live-phase13-final-gate.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));

  const pass =
    report.checks.customerNameRendering &&
    report.checks.turkishSearch &&
    report.checks.incompleteIdentityWarning &&
    report.checks.identityCorrection &&
    report.checks.identityAudit &&
    report.checks.nonAdminDenial &&
    report.checks.providerMap &&
    report.checks.mapListSync &&
    report.checks.emergencyPrimary &&
    report.checks.duplicateDenial &&
    report.checks.locationUnauthorized &&
    report.checks.locationAuthorized &&
    report.checks.locationAudit;

  process.exit(pass ? 0 : 2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
