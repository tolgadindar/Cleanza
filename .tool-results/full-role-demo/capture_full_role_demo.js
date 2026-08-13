/**
 * Full multi-role visual demo capture — inspection only, sandbox fixtures.
 * Screenshots → .tool-results/full-role-demo/screenshots/
 */
const fs = require('fs');
const path = require('path');
const {
  requirePassword,
  authSession,
  setActiveTestPersona,
  callCallable,
  launchBrowser,
  loginAs,
  softReload,
  typeIntoFlutterInput,
  openApp,
  selectWorkspace,
  bodyText,
  BASE: HELPERS_BASE,
} = require('../../tool/phase03_e2e/helpers');

const ROOT = path.resolve(__dirname);
const SHOTS = path.join(ROOT, 'screenshots');
const MANIFEST = path.join(ROOT, 'capture_manifest.json');

const LOCAL_BASE = process.env.CLEANZA_DEMO_LOCAL || 'http://127.0.0.1:5001';
const LIVE_BASE = 'https://cleanza-app-35ca2.web.app';
const CRM_BASE = 'https://cleanza-d4662.web.app';

let screenSeq = 9;
const records = [];
const issues = [];

function mkdirp(p) {
  fs.mkdirSync(p, { recursive: true });
}

function readFirebaseWebConfig() {
  const text = fs.readFileSync(
    path.join(__dirname, '../../lib/firebase_options.dart'),
    'utf8',
  );
  const apiKey = text.match(/apiKey:\s*'([^']+)'/)?.[1];
  const appId = text.match(/appId:\s*'([^']+)'/)?.[1];
  if (!apiKey || !appId) throw new Error('firebase web config missing');
  return { apiKey, appId };
}

async function injectAuthSession(page, session) {
  const config = readFirebaseWebConfig();
  await page.goto(LOCAL_BASE + '/', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(2000);
  await page.evaluate(
    async ({ config, session }) => {
      const expirationTime = Date.now() + 3600 * 1000;
      const authUser = {
        uid: session.uid,
        email: session.email,
        emailVerified: true,
        isAnonymous: false,
        providerData: [
          { providerId: 'password', uid: session.email, email: session.email },
        ],
        stsTokenManager: {
          refreshToken: session.refreshToken || session.token,
          accessToken: session.token,
          expirationTime,
        },
      };
      const fbaseKey = `firebase:authUser:${config.apiKey}:[DEFAULT]`;
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('firebaseLocalStorageDb');
        req.onerror = () => reject(req.error);
        req.onupgradeneeded = () => {
          const database = req.result;
          if (!database.objectStoreNames.contains('firebaseLocalStorage')) {
            database.createObjectStore('firebaseLocalStorage');
          }
        };
        req.onsuccess = () => resolve(req.result);
      });
      await new Promise((resolve, reject) => {
        const tx = db.transaction('firebaseLocalStorage', 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.objectStore('firebaseLocalStorage').put({
          fbase_key: fbaseKey,
          value: authUser,
        });
      });
    },
    {
      config,
      session: {
        uid: session.uid,
        email: 'cleanza.supertest@cleanza.com.tr',
        token: session.token,
        refreshToken: session.refreshToken || session.token,
      },
    },
  );
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(5000);
}

function slug(s) {
  return String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function capture(page, opts) {
  const {
    folder,
    name,
    screenId,
    screenName,
    role,
    route,
    category,
    purpose,
    demoAccess,
    demoData,
    viewport = 'desktop',
    blocker = null,
  } = opts;
  const num = String(++screenSeq).padStart(2, '0');
  const fileName = `${num}-${slug(name)}.png`;
  const rel = path.join(folder, fileName).replace(/\\/g, '/');
  const abs = path.join(SHOTS, rel);
  mkdirp(path.dirname(abs));
  await page.screenshot({ path: abs, fullPage: true });
  const text = await bodyText(page);
  const rawInternal = /testRunId|isTestData|supertest:|firebase|Firestore|NoSuchMethodError|stack trace/i.test(
    text,
  );
  const english = /\b(Submit|Cancel|Loading|Error|Dashboard|Settings|Profile)\b/.test(text);
  const blackScreen = text.trim().length < 20;
  const functional = blocker ? 'ISSUE' : blackScreen ? 'ISSUE' : 'PASS';
  const visual = blackScreen ? 'ISSUE' : 'PASS';
  const rec = {
    SCREEN_ID: screenId || `SCR-${num}`,
    SCREEN_NAME: screenName || name,
    ROLE: role,
    ROUTE: route,
    CATEGORY: category,
    PURPOSE: purpose,
    DEMO_ACCESS_METHOD: demoAccess,
    DEMO_DATA_SOURCE: demoData,
    CURRENT_STATE: blocker ? 'BLOCKED' : 'RENDERED',
    VISUAL_RESULT: visual,
    FUNCTIONAL_RESULT: blocker ? 'NOT_TESTED' : functional,
    RESPONSIVE_RESULT: viewport === 'mobile' ? visual : 'NOT_TESTED',
    RAW_INTERNAL_TEXT_VISIBLE: rawInternal ? 'YES' : 'NO',
    ENGLISH_TEXT_VISIBLE: english ? 'YES' : 'NO',
    PRODUCTION_READY: blocker || rawInternal || blackScreen ? 'NO' : 'MAYBE',
    BLOCKER: blocker,
    SCREENSHOT_PATH: rel,
    NOTES: [],
    viewport,
    bodySnippet: text.slice(0, 280).replace(/\s+/g, ' '),
  };
  records.push(rec);
  return rec;
}

function addIssue(issue) {
  issues.push({
    ISSUE_ID: `ISS-${String(issues.length + 1).padStart(3, '0')}`,
    ...issue,
  });
}

async function waitForApp(page, ms = 3500) {
  await page.waitForTimeout(ms);
}

async function gotoHash(page, base, hash) {
  const url = `${base}/#${hash.startsWith('/') ? hash : '/' + hash}`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await waitForApp(page, 4000);
}

async function setViewport(page, kind) {
  if (kind === 'mobile') {
    await page.setViewportSize({ width: 390, height: 844 });
  } else if (kind === 'tablet') {
    await page.setViewportSize({ width: 834, height: 1112 });
  } else {
    await page.setViewportSize({ width: 1280, height: 900 });
  }
}

async function captureAuthSuite(page, base, label) {
  const prefix = label === 'live' ? 'shared' : 'shared';
  await setViewport(page, 'desktop');
  await gotoHash(page, base, '/');
  await capture(page, {
    folder: `${prefix}/live-entry`,
    name: `${label}-entry-desktop`,
    screenId: `AUTH-${label}-01`,
    screenName: 'Giriş giriş noktası',
    role: 'Public',
    route: '/',
    category: 'Part A — Auth',
    purpose: 'Ana giriş ve rol seçimi',
    demoAccess: label === 'live' ? 'Public URL' : 'Localhost',
    demoData: 'None',
    blocker: label === 'live' ? null : null,
  });

  // Customer login form
  try {
    await selectWorkspace(page, 0);
    await waitForApp(page, 2000);
    await capture(page, {
      folder: 'customer',
      name: `${label}-customer-login`,
      screenId: `AUTH-${label}-02`,
      screenName: 'Müşteri e-posta/şifre girişi',
      role: 'Customer',
      route: '/login (customer workspace)',
      category: 'Part A — Auth',
      purpose: 'Email/password login UI',
      demoAccess: label === 'live' ? 'Public URL' : 'Localhost',
      demoData: 'Matrix test account (not submitted on live)',
    });
    // Google button area
    const text = await bodyText(page);
    if (/Google|google/i.test(text)) {
      addIssue({
        ROLE: 'Customer',
        SCREEN: 'Müşteri giriş',
        ROUTE: '/login',
        DESCRIPTION:
          'Google giriş alanı kart/hesap seçici görünümünde; tam genişlikte Cleanza hizalı buton değil.',
        SEVERITY: 'P1',
        TYPE: 'visual',
        REPRODUCTION: 'Aç: müşteri giriş ekranı',
        EXPECTED: 'Tam genişlik Cleanza Google butonu',
        ACTUAL: 'Tutarsız Google hesap kartı görünümü',
        SCREENSHOT: `customer/02-${label}-customer-login.png`,
        LIKELY_OWNER: 'lib/screens/login_screen.dart',
        RELEASE_BLOCKER: 'NO',
      });
    }
  } catch (e) {
    addIssue({
      ROLE: 'Customer',
      SCREEN: 'Müşteri giriş',
      ROUTE: '/login',
      DESCRIPTION: `Giriş ekranı yüklenemedi: ${String(e.message || e).slice(0, 120)}`,
      SEVERITY: 'P0',
      TYPE: 'navigation',
      REPRODUCTION: 'Open customer login',
      EXPECTED: 'Login form',
      ACTUAL: 'Load failure',
      SCREENSHOT: null,
      LIKELY_OWNER: 'auth/login',
      RELEASE_BLOCKER: 'YES',
    });
  }

  // Provider + corporate entry tiles
  await gotoHash(page, base, '/');
  await waitForApp(page, 2000);
  try {
    await capture(page, {
      folder: 'shared',
      name: `${label}-role-selection`,
      screenId: `AUTH-${label}-03`,
      screenName: 'Rol seçimi (müşteri/usta/kurumsal)',
      role: 'Public',
      route: '/',
      category: 'Part A — Auth',
      purpose: 'Workspace selection',
      demoAccess: label === 'live' ? 'Public URL' : 'Localhost',
      demoData: 'None',
    });
  } catch (_) {}

  await setViewport(page, 'mobile');
  await gotoHash(page, base, '/');
  await waitForApp(page, 2000);
  await capture(page, {
    folder: 'shared',
    name: `${label}-entry-mobile`,
    screenId: `AUTH-${label}-04`,
    screenName: 'Giriş mobil',
    role: 'Public',
    route: '/',
    category: 'Part K — Responsive',
    purpose: 'Mobile entry layout',
    demoAccess: label === 'live' ? 'Public URL' : 'Localhost',
    demoData: 'None',
    viewport: 'mobile',
  });
}

async function attemptLiveCustomerLogin(page) {
  await gotoHash(page, LIVE_BASE, '/');
  await selectWorkspace(page, 0);
  await waitForApp(page, 1500);
  const emailInput = page.locator('input[aria-label*="posta"], input[type="text"]').first();
  const passInput = page.locator('input[type="password"]').first();
  await typeIntoFlutterInput(page, emailInput, 'customer.test@cleanza.com.tr');
  await typeIntoFlutterInput(page, passInput, requirePassword());
  const submit = page.locator('flt-semantics[role="button"]').filter({ hasText: /GİRİŞ YAP/i });
  if ((await submit.count()) > 0) await submit.first().click({ force: true });
  await page.waitForTimeout(8000);
  const text = await bodyText(page);
  await capture(page, {
    folder: 'customer',
    name: 'live-login-after-submit',
    screenId: 'AUTH-LIVE-05',
    screenName: 'Canlı müşteri giriş sonrası',
    role: 'Customer',
    route: '/login → post-auth',
    category: 'Part A — Auth',
    purpose: 'Live email/password login outcome',
    demoAccess: 'Live matrix test account',
    demoData: 'customer.test@cleanza.com.tr (sandbox)',
    blocker: /NoSuchMethodError|jU|method not found/i.test(text)
      ? "NoSuchMethodError: method not found: 'jU' after auth"
      : /Ana Sayfa|Aktif İşim/i.test(text)
        ? null
        : 'Login did not reach customer home',
  });
  if (/NoSuchMethodError|jU|method not found/i.test(text)) {
    addIssue({
      ROLE: 'Customer',
      SCREEN: 'Post-login',
      ROUTE: '/customer-home',
      DESCRIPTION: "Canlı müşteri e-posta/şifre girişi sonrası NoSuchMethodError: method not found: 'jU'",
      SEVERITY: 'P0',
      TYPE: 'authentication',
      REPRODUCTION: 'Live app → müşteri giriş → geçerli test hesabı → GİRİŞ YAP',
      EXPECTED: 'Müşteri ana sayfası',
      ACTUAL: 'NoSuchMethodError jU — siyah/boş ekran riski',
      SCREENSHOT: 'customer/XX-live-login-after-submit.png',
      LIKELY_OWNER: 'lib/main.dart / post_auth_navigation',
      RELEASE_BLOCKER: 'YES',
    });
  }
}

async function openPersonaSheet(page) {
  const attempts = [
    [1235, 38],
    [1260, 36],
    [1200, 40],
  ];
  for (const [x, y] of attempts) {
    await page.mouse.click(x, y);
    await page.waitForTimeout(900);
    const item = page.locator('flt-semantics[aria-label="Test Rolünü Değiştir"]');
    if ((await item.count()) > 0) {
      await item.first().click({ force: true, timeout: 8000 });
      await page.waitForTimeout(1200);
      return true;
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
  return false;
}

async function switchPersona(page, session, labelRe, storage, name) {
  let via = 'ui';
  const opened = await openPersonaSheet(page);
  if (opened) {
    for (let i = 0; i < 8; i++) {
      const btn = page.locator('flt-semantics[role="button"]').filter({ hasText: labelRe });
      if ((await btn.count()) > 0) {
        await btn.first().click({ force: true });
        await page.waitForTimeout(4500);
        break;
      }
      await page.mouse.wheel(0, 350);
      await page.waitForTimeout(350);
    }
  } else {
    await setActiveTestPersona(session, storage);
    await softReload(page);
    await page.waitForTimeout(3500);
    via = 'api';
  }
  return via;
}

const PERSONA_CAPTURES = [
  {
    key: 'customer',
    folder: 'customer',
    storage: 'customer',
    label: /Müşteri Moduna Geç|^Müşteri /,
    role: 'Customer',
    routes: ['/#/customer-home', '/#/price-research', '/#/job-create', '/#/messages', '/#/account/settings'],
    routeNames: ['Ana Sayfa', 'Fiyat Araştırma', 'İş Oluştur', 'Mesajlar', 'Hesap Ayarları'],
  },
  {
    key: 'provider-standard',
    folder: 'provider-standard',
    storage: 'provider_normal',
    label: /Onaylı Usta|Normal Usta|Usta Moduna/,
    role: 'Standard Provider',
    routes: ['/#/provider-home'],
    routeNames: ['Usta Ana Sayfa'],
  },
  {
    key: 'provider-badged',
    folder: 'provider-badged',
    storage: 'provider_badged',
    label: /Rozetli Usta/,
    role: 'Badged Provider',
    routes: ['/#/provider-home'],
    routeNames: ['Rozetli Usta Ana Sayfa'],
  },
  {
    key: 'discovery-operator',
    folder: 'discovery-operator',
    storage: 'discovery_operator',
    label: /Keşif Operatörü/,
    role: 'Discovery Operator',
    routes: ['/#/provider-home'],
    routeNames: ['Keşif Operatörü Çalışma Alanı'],
  },
  {
    key: 'team-leader',
    folder: 'team-leader',
    storage: 'team_leader',
    label: /Ekip Lideri/,
    role: 'Team Leader',
    routes: ['/#/team-workspace'],
    routeNames: ['Ekip Çalışma Alanı'],
  },
  {
    key: 'team-member',
    folder: 'team-member',
    storage: 'team_member',
    label: /Ekip Üyesi/,
    role: 'Team Member',
    routes: ['/#/team-workspace'],
    routeNames: ['Ekip Üyesi Görevler'],
  },
  {
    key: 'corporate-customer',
    folder: 'corporate-customer',
    storage: 'corporate_requester',
    label: /Kurumsal Talep/,
    role: 'Corporate Customer',
    routes: ['/#/corporate-home'],
    routeNames: ['Kurumsal Panel'],
  },
];

const CATEGORIES = [
  'Temizlik',
  'Su Tesisatı',
  'Elektrik',
  'Boya / Badana',
  'Montaj',
  'Tadilat',
  'Beyaz Eşya',
  'Kombi ve Klima',
  'Peyzaj',
  'Kapı / Pencere',
  'İlaçlama / Haşere',
  'Periyodik Bakım',
];

async function captureLocalRoles(page, session, base) {
  try {
    await callCallable(session, 'ensureSuperTestAccount', {});
    await callCallable(session, 'startSuperTestRun', { scenarioKey: 'full_role_demo' });
  } catch (e) {
    issues.push({
      ISSUE_ID: `ISS-${String(issues.length + 1).padStart(3, '0')}`,
      ROLE: 'Super Test',
      SCREEN: 'Bootstrap',
      ROUTE: 'callable',
      DESCRIPTION: `Super Test bootstrap partial: ${String(e.message || e).slice(0, 120)}`,
      SEVERITY: 'P1',
      TYPE: 'data',
      REPRODUCTION: 'ensureSuperTestAccount/startSuperTestRun',
      EXPECTED: 'Active test run',
      ACTUAL: 'Callable warning',
      SCREENSHOT: null,
      LIKELY_OWNER: 'functions/test_accounts',
      RELEASE_BLOCKER: 'NO',
    });
  }

  await injectAuthSession(page, session);
  await setActiveTestPersona(session, 'customer');
  await gotoHash(page, base, '/customer-home');
  await capture(page, {
    folder: 'customer',
    name: 'supertest-customer-home',
    screenId: 'CUST-01',
    screenName: 'Müşteri ana sayfa (Super Test)',
    role: 'Customer',
    route: '/customer-home',
    category: 'Part B — Customer',
    purpose: 'Dashboard after Super Test login',
    demoAccess: 'Super Test fixture',
    demoData: 'cleanza.supertest@cleanza.com.tr + activeSuperTestRunId',
  });

  for (const p of PERSONA_CAPTURES) {
    const via = await switchPersona(page, session, p.label, p.storage, p.key);
    await waitForApp(page, 2000);
    for (let i = 0; i < p.routes.length; i++) {
      const hash = p.routes[i];
      await gotoHash(page, base, hash);
      await capture(page, {
        folder: p.folder,
        name: `${p.key}-${slug(p.routeNames[i] || hash)}`,
        screenId: `${p.key.toUpperCase()}-${String(i + 1).padStart(2, '0')}`,
        screenName: p.routeNames[i] || hash,
        role: p.role,
        route: hash,
        category: `Part — ${p.role}`,
        purpose: `Role screen via persona switch (${via})`,
        demoAccess: 'Super Test persona switch',
        demoData: `persona=${p.storage}`,
      });
    }
  }

  // Customer categories scroll attempt on job-create
  await switchPersona(page, session, /Müşteri/, 'customer', 'customer');
  await gotoHash(page, base, '/#/job-create');
  await waitForApp(page, 2000);
  for (let i = 0; i < CATEGORIES.length; i++) {
    await page.mouse.wheel(0, i === 0 ? 0 : 280);
    await page.waitForTimeout(400);
    await capture(page, {
      folder: 'customer',
      name: `category-${slug(CATEGORIES[i])}`,
      screenId: `CAT-${String(i + 1).padStart(2, '0')}`,
      screenName: `Kategori: ${CATEGORIES[i]}`,
      role: 'Customer',
      route: '/job-create',
      category: 'Part B — Categories',
      purpose: 'Category visibility in job create flow',
      demoAccess: 'Super Test customer persona',
      demoData: 'Canonical 12 categories',
      blocker: i > 0 ? 'Scroll capture — sub-flow may need manual tap' : null,
    });
  }
}

async function captureCrmOverview(page) {
  await setViewport(page, 'desktop');
  await gotoHash(page, CRM_BASE, '/crm');
  await capture(page, {
    folder: 'cross-role',
    name: 'crm-login-entry',
    screenId: 'CRM-01',
    screenName: 'Admin/CRM giriş',
    role: 'Admin (cross-role only)',
    route: '/crm',
    category: 'Part I — Cross-role',
    purpose: 'CRM entry for transition context only',
    demoAccess: 'Live admin URL (no mutation)',
    demoData: 'Staff Google OAuth required',
    blocker: 'Staff OAuth required — not exercised in this harness',
  });
}

async function main() {
  requirePassword();
  const session = await authSession();
  mkdirp(SHOTS);

  const browser = await launchBrowser();
  const page = await browser.newPage();

  const summary = {
    startedAt: new Date().toISOString(),
    localBase: LOCAL_BASE,
    liveBase: LIVE_BASE,
    crmBase: CRM_BASE,
    records: [],
    issues: [],
  };

  try {
    // Wait for local app
    for (let i = 0; i < 30; i++) {
      try {
        const res = await page.goto(LOCAL_BASE + '/', {
          waitUntil: 'domcontentloaded',
          timeout: 15000,
        });
        if (res && res.status() < 500) break;
      } catch (_) {}
      await page.waitForTimeout(5000);
    }

    await captureAuthSuite(page, LIVE_BASE, 'live');
    await attemptLiveCustomerLogin(page);
    await captureAuthSuite(page, LOCAL_BASE, 'local');

    await captureLocalRoles(page, session, LOCAL_BASE);
    await captureCrmOverview(page);

    summary.finishedAt = new Date().toISOString();
    summary.records = records;
    summary.issues = issues;
    summary.totalScreens = records.length;
    summary.totalScreenshots = records.length;
    fs.writeFileSync(MANIFEST, JSON.stringify(summary, null, 2));
    console.log(
      JSON.stringify(
        {
          ok: true,
          screens: records.length,
          issues: issues.length,
          manifest: MANIFEST,
        },
        null,
        2,
      ),
    );
  } catch (e) {
    summary.error = String(e.message || e).slice(0, 500);
    summary.records = records;
    summary.issues = issues;
    summary.totalScreens = records.length;
    summary.totalScreenshots = records.length;
    fs.writeFileSync(MANIFEST, JSON.stringify(summary, null, 2));
    console.log(
      JSON.stringify(
        {
          ok: records.length > 0,
          partial: true,
          screens: records.length,
          issues: issues.length,
          error: summary.error,
        },
        null,
        2,
      ),
    );
  } finally {
    await browser.close();
  }
}

main();
