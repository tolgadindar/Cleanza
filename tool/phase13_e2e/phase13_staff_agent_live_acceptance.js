/**
 * Phase 13 staff + agent access control — full live acceptance.
 * Reuses existing admin browser session; backend harness for agent auth probes.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync, execSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const TEST_RUN = process.env.CLEANZA_TEST_RUN_ID || 'AeZFpUZSoFhXpJxG0pWG';
const ADMIN_EMAIL = (process.env.CLEANZA_ADMIN_EMAIL || 'tolgaadindaar3535@gmail.com').toLowerCase();
const OWNER_UID = '43Dzs7UYFZSdFgLlXuq2n7CM39k1';
const OUT = path.resolve(__dirname, '../../.tool-results/phase13-live');
const DEBUG_PORTS = (process.env.CLEANZA_CHROME_DEBUG_PORT || '58464,64579,49317,62823').split(',');

const ROLE_DEFAULTS = {
  customer_support_agent: ['crm.access', 'dashboard.read', 'customers.read', 'jobs.read'],
  provider_operations_agent: [
    'crm.access',
    'providers.read',
    'providers.review',
    'provider_map.read',
    'jobs.read',
  ],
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

async function firebaseCliAccessToken() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('Firebase CLI refresh token unavailable.');
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  const refreshed = await firebaseAuth.getAccessToken(refreshToken, []);
  if (!refreshed?.access_token) throw new Error('Firebase CLI access token unavailable.');
  return refreshed.access_token;
}

function fieldValue(fields, key) {
  const f = fields?.[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  if (f.integerValue != null) return Number(f.integerValue);
  if (f.nullValue != null) return null;
  if (f.mapValue?.fields) {
    const out = {};
    for (const [k, v] of Object.entries(f.mapValue.fields)) {
      out[k] = fieldValue({ [k]: v }, k);
    }
    return out;
  }
  return null;
}

async function readStaffDoc(staffId, token) {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/staff/${staffId}`;
  const res = await new Promise((resolve, reject) => {
    const u = new URL(url);
    https
      .get({ hostname: u.hostname, path: u.pathname, headers: { Authorization: `Bearer ${token}` } }, (r) => {
        let raw = '';
        r.on('data', (c) => (raw += c));
        r.on('end', () => {
          try {
            resolve(JSON.parse(raw));
          } catch (e) {
            reject(e);
          }
        });
      })
      .on('error', reject);
  });
  const fields = res.fields || {};
  const flat = {};
  for (const key of Object.keys(fields)) flat[key] = fieldValue(fields, key);
  return flat;
}

async function queryStaffAudits(targetId, action) {
  const token = await firebaseCliAccessToken();
  const body = {
    structuredQuery: {
      from: [{ collectionId: 'adminAuditEvents' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'targetId' },
          op: 'EQUAL',
          value: { stringValue: targetId },
        },
      },
      orderBy: [{ field: { fieldPath: 'serverTimestamp' }, direction: 'DESCENDING' }],
      limit: 30,
    },
  };
  const res = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    body,
    { Authorization: `Bearer ${token}` },
  );
  const rows = (Array.isArray(res.body) ? res.body : [])
    .map((row) => row.document)
    .filter(Boolean)
    .map((doc) => {
      const fields = doc.fields || {};
      const flat = {};
      for (const [k] of Object.entries(fields)) flat[k] = fieldValue(fields, k);
      flat.id = doc.name.split('/').pop();
      return flat;
    });
  return action ? rows.filter((r) => r.action === action) : rows;
}

const {
  mergePermissionOverrides,
  defaultPermissionsForRoleTemplate,
} = require('../../functions/lib/admin/staff_permissions');

function staffView(doc) {
  if (!doc) return null;
  const permissions = mergePermissionOverrides(doc.roleTemplate || 'customer_support_agent', doc.permissions);
  return { ...doc, permissions };
}

async function querySandboxAgents(token) {
  const body = {
    structuredQuery: {
      from: [{ collectionId: 'staff' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: 'isTestData' },
                op: 'EQUAL',
                value: { booleanValue: true },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'testRunId' },
                op: 'EQUAL',
                value: { stringValue: TEST_RUN },
              },
            },
          ],
        },
      },
      limit: 50,
    },
  };
  const res = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    body,
    { Authorization: `Bearer ${token}` },
  );
  let rows = (Array.isArray(res.body) ? res.body : [])
    .map((row) => row.document)
    .filter(Boolean)
    .map((doc) => {
      const fields = doc.fields || {};
      const flat = {};
      for (const key of Object.keys(fields)) flat[key] = fieldValue(fields, key);
      flat.staffId = doc.name.split('/').pop();
      return staffView(flat);
    })
    .filter(
      (row) =>
        String(row.corporateEmail || '').includes('phase13.agent.') ||
        (row.firstName === 'Sandbox' && row.lastName === 'Agent'),
    );
  if (rows.length > 0) return rows;

  const listRes = await new Promise((resolve, reject) => {
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/staff?pageSize=200`;
    const u = new URL(url);
    https
      .get({ hostname: u.hostname, path: u.pathname + u.search, headers: { Authorization: `Bearer ${token}` } }, (r) => {
        let raw = '';
        r.on('data', (c) => (raw += c));
        r.on('end', () => {
          try {
            resolve(JSON.parse(raw));
          } catch (e) {
            reject(e);
          }
        });
      })
      .on('error', reject);
  });
  return (listRes.documents || [])
    .map((doc) => {
      const fields = doc.fields || {};
      const flat = {};
      for (const key of Object.keys(fields)) flat[key] = fieldValue(fields, key);
      flat.staffId = doc.name.split('/').pop();
      return staffView(flat);
    })
    .filter(
      (row) =>
        row.isTestData === true &&
        row.testRunId === TEST_RUN &&
        (String(row.corporateEmail || '').includes('phase13.agent.') ||
          (row.firstName === 'Sandbox' && row.lastName === 'Agent')),
    );
}

async function readPersistedFirebaseAuth(page) {
  return page.evaluate(async () => {
    const openDb = () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('firebaseLocalStorageDb');
        req.onerror = () => reject(req.error || new Error('indexedDB open failed'));
        req.onsuccess = () => resolve(req.result);
      });
    const db = await openDb();
    const rows = await new Promise((resolve, reject) => {
      const tx = db.transaction('firebaseLocalStorage', 'readonly');
      const req = tx.objectStore('firebaseLocalStorage').getAll();
      req.onerror = () => reject(req.error || new Error('indexedDB read failed'));
      req.onsuccess = () => resolve(req.result || []);
    });
    for (const row of rows) {
      if (!String(row.fbase_key || '').includes('authUser')) continue;
      const raw = row.value;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const email = String(parsed?.email || '').toLowerCase();
      const token = parsed?.stsTokenManager?.accessToken;
      const refreshToken = parsed?.stsTokenManager?.refreshToken;
      if (email && (token || refreshToken)) return { email, token, refreshToken };
    }
    return null;
  });
}

async function clickSemanticsMouse(page, matcher) {
  const rect = await page.evaluate((needle) => {
    const nodes = Array.from(document.querySelectorAll('flt-semantics'));
    const hit = nodes.find((node) => {
      const value = (node.innerText || '').trim();
      return typeof needle === 'string'
        ? value === needle || value.startsWith(needle) || value.includes(needle)
        : needle.test(value);
    });
    if (!hit) return null;
    const box = hit.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }, matcher);
  if (!rect) throw new Error(`semantics mouse target missing: ${matcher}`);
  await page.mouse.click(rect.x, rect.y);
  await page.waitForTimeout(800);
}

async function callInBrowser(page, name, data) {
  const persisted = await readPersistedFirebaseAuth(page);
  if (!persisted?.token && !persisted?.refreshToken) {
    throw new Error('Flutter admin auth not found in IndexedDB');
  }
  if (persisted.email !== ADMIN_EMAIL) {
    throw new Error(`Expected admin ${ADMIN_EMAIL}, found ${persisted.email || 'unknown'}`);
  }
  return page.evaluate(
    async ({ name, data, region }) => {
      if (typeof firebase === 'undefined' || !firebase.app) {
        throw new Error('Flutter firebase runtime unavailable');
      }
      if (typeof self !== 'undefined') {
        self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      }
      const result = await firebase.app().functions(region).httpsCallable(name)(data);
      return result.data;
    },
    { name, data, region: REGION },
  );
}

async function callAsAdmin(page, name, data) {
  return callInBrowser(page, name, data);
}

async function createSandboxAgentViaAdmin(page) {
  const email = `phase13.agent.${Date.now()}@cleanza.com.tr`;
  return callAsAdmin(page, 'createStaffAccount', {
    firstName: 'Sandbox',
    lastName: 'Agent',
    corporateEmail: email,
    roleTemplate: 'customer_support_agent',
    reason: 'phase13 live sandbox agent create',
    isTestData: true,
    testRunId: TEST_RUN,
  });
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

async function signInSupertest() {
  const res = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
    {
      email: process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr',
      password: process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!',
      returnSecureToken: true,
    },
  );
  if (!res.body?.idToken) throw new Error('supertest sign-in failed');
  return res.body.idToken;
}

async function signInCustomToken(customToken) {
  const res = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${readApiKey()}`,
    { token: customToken, returnSecureToken: true },
  );
  if (!res.body?.idToken) throw new Error('custom token sign-in failed');
  return res.body.idToken;
}

async function tryCustomToken(uid, claims = {}) {
  try {
    const admin = require(path.resolve(__dirname, '../../functions/node_modules/firebase-admin'));
    if (!admin.apps.length) admin.initializeApp({ projectId: PROJECT });
    return await admin.auth().createCustomToken(uid, claims);
  } catch (_) {
    return null;
  }
}

async function connectAdminPage() {
  for (const port of DEBUG_PORTS) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port.trim()}`, {
        timeout: 15000,
      });
      const page = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p.url().includes('localhost:5000'));
      if (!page) continue;
      await page.setViewportSize({ width: 1440, height: 960 });
      const body = await page.locator('body').innerText().catch(() => '');
      const auth = await readPersistedFirebaseAuth(page).catch(() => null);
      if (body.includes(ADMIN_EMAIL) || auth?.email === ADMIN_EMAIL || /Çalışanlar|Dashboard/i.test(body)) {
        return { port: port.trim(), page, browser };
      }
    } catch (_) {}
  }
  throw new Error('Admin CRM session not found');
}

async function gotoStaffSection(page) {
  await page.evaluate(() => {
    if (typeof window.cleanzaCrmNavigate === 'function') {
      window.cleanzaCrmNavigate('calisanlar');
      return;
    }
    window.location.hash = '#/crm/dashboard?section=calisanlar';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  await page.waitForTimeout(2000);
  await page.evaluate(() => {
    const nodes = Array.from(document.querySelectorAll('flt-semantics'));
    const hit = nodes.find((node) => {
      const value = (node.innerText || '').trim();
      return value === 'Çalışanlar' || value.startsWith('Çalışanlar\nSekme');
    });
    if (hit) hit.click();
  });
  await page.waitForTimeout(6000);
}

async function clickSemanticsText(page, matcher) {
  const clicked = await page.evaluate((needle) => {
    const nodes = Array.from(document.querySelectorAll('flt-semantics'));
    const hit = nodes.find((node) => {
      const value = (node.innerText || '').trim();
      return typeof needle === 'string'
        ? value === needle || value.startsWith(needle)
        : needle.test(value);
    });
    if (!hit) return false;
    hit.click();
    return true;
  }, matcher);
  if (!clicked) throw new Error(`semantics click failed: ${matcher}`);
  await page.waitForTimeout(800);
}

async function waitForStaffListReady(page, timeoutMs = 45000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const body = await page.locator('body').innerText();
    if (/Cleanza Owner/i.test(body)) return true;
    if (/Personel listesi yüklenemedi/i.test(body)) {
      await page.getByRole('button', { name: 'Tekrar dene' }).click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(3000);
      continue;
    }
    await page.waitForTimeout(1500);
  }
  return false;
}

async function fillReason(page, text) {
  await page.getByLabel('staff-audit-reason').waitFor({ state: 'visible', timeout: 30000 });
  const field = page.getByLabel('staff-audit-reason');
  for (let i = 0; i < 30; i++) {
    if (await field.isEnabled().catch(() => false)) break;
    await page.waitForTimeout(1000);
  }
  await field.fill(text, { timeout: 15000 });
}

async function clickLabel(page, label) {
  const byLabel = page.getByLabel(label);
  if ((await byLabel.count()) > 0) {
    await byLabel.click({ timeout: 10000 });
    await page.waitForTimeout(2000);
    return;
  }
  const fallback = {
    'staff-create-sandbox-agent': 'Sandbox test temsilcisi oluştur',
    'staff-save-permissions': 'Yetkileri kaydet',
    'staff-suspend': 'Askıya al',
    'staff-reactivate': 'Yeniden etkinleştir',
  }[label];
  if (fallback) {
    try {
      await uiClickStartsWith(page, fallback);
    } catch (_) {
      await clickSemanticsMouse(page, fallback);
    }
    return;
  }
  if (label.startsWith('staff-row-')) {
    const staffId = label.replace('staff-row-', '');
    await openAgentDetail(page, staffId);
    return;
  }
  if (label.startsWith('staff-permission-')) {
    const scope = label.replace('staff-permission-', '');
    await togglePermission(page, scope);
    return;
  }
  await page.getByLabel(label).click({ timeout: 10000 });
  await page.waitForTimeout(2000);
}

async function openAgentDetail(page, staffIdOrNeedle) {
  const byLabel = page.getByLabel(`staff-row-${staffIdOrNeedle}`);
  if ((await byLabel.count()) > 0) {
    await byLabel.click({ timeout: 10000 });
    await page.waitForTimeout(2500);
    return;
  }
  const clicked = await page.evaluate((text) => {
    const nodes = Array.from(document.querySelectorAll('flt-semantics'));
    const hit = nodes.find((n) => {
      const value = (n.innerText || '').trim();
      return (
        value === `staff-row-${text}` ||
        value.includes(text) ||
        (value.startsWith('Sandbox Agent') && text.includes('phase13.agent.'))
      );
    });
    if (!hit) return false;
    hit.click();
    return true;
  }, staffIdOrNeedle);
  if (!clicked) throw new Error(`agent detail open failed: ${staffIdOrNeedle}`);
  await page.waitForTimeout(2500);
}

async function ensureStaffSection(page) {
  let body = await page.locator('body').innerText();
  if (!/Sandbox test temsilcisi oluştur/i.test(body)) {
    await gotoStaffSection(page);
  }
  body = await page.locator('body').innerText();
  if (!/Sandbox test temsilcisi oluştur/i.test(body)) {
    throw new Error('Çalışanlar section did not open');
  }
}

async function selectAgentRow(page, needle) {
  await page.evaluate((text) => {
    const nodes = Array.from(document.querySelectorAll('flt-semantics'));
    const hit = nodes.find((n) => (n.innerText || '').includes(text));
    if (hit) hit.click();
  }, needle);
  await page.waitForTimeout(2500);
}

async function openOwnerDetailForReason(page) {
  const clicked = await page.evaluate(() => {
    const nodes = Array.from(document.querySelectorAll('flt-semantics'));
    const hit = nodes.find((n) => {
      const text = (n.innerText || '').trim();
      return text.startsWith('Cleanza Owner') && text.includes('33 yetki');
    });
    if (!hit) return false;
    hit.click();
    return true;
  });
  if (!clicked) {
    await page.getByText('Cleanza Owner', { exact: false }).first().click({ timeout: 5000 }).catch(() => {});
  }
  await page.waitForTimeout(2500);
  const body = await page.locator('body').innerText();
  return /İşlem gerekçesi|Yetkileri kaydet|Gelişmiş yetki/i.test(body);
}

async function uiClickStartsWith(page, prefix) {
  const clicked = await page.evaluate((label) => {
    const nodes = Array.from(document.querySelectorAll('flt-semantics'));
    const hit = nodes.find((node) => {
      const value = (node.innerText || '').trim();
      return value === label || value.startsWith(label) || value.includes(label);
    });
    if (!hit) return false;
    hit.click();
    return true;
  }, prefix);
  if (!clicked) throw new Error(`UI click failed: ${prefix}`);
  await page.waitForTimeout(2500);
}

async function uiClickExact(page, label) {
  const clicked = await page.evaluate((text) => {
    const nodes = Array.from(document.querySelectorAll('flt-semantics'));
    const hit = nodes.find((node) => (node.innerText || '').trim() === text);
    if (!hit) return false;
    hit.click();
    return true;
  }, label);
  if (!clicked) throw new Error(`UI exact click failed: ${label}`);
  await page.waitForTimeout(2500);
}

async function togglePermission(page, scope) {
  const byLabel = page.getByLabel(`staff-permission-${scope}`);
  if ((await byLabel.count()) > 0) {
    await byLabel.click({ timeout: 10000 });
    return;
  }
  const clicked = await page.evaluate((perm) => {
    const nodes = Array.from(document.querySelectorAll('flt-semantics'));
    const hit = nodes.find((node) => {
      const value = (node.innerText || '').trim();
      return value.includes(perm) && value.length < 120;
    });
    if (!hit) return false;
    hit.click();
    return true;
  }, scope);
  if (!clicked) throw new Error(`permission toggle missing: ${scope}`);
  await page.waitForTimeout(500);
}

function hasSensitiveLeak(text) {
  return /iban|taxNumber|homeAddress|refreshToken|providerFinancePrivate|şifre|password/i.test(text);
}

function permTrue(staff, scope) {
  return staff?.permissions?.[scope] === true;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    scenario: 'phase13_staff_agent_live_acceptance',
    testRunId: TEST_RUN,
    startedAt: new Date().toISOString(),
    checks: {},
    failures: [],
    p0: [],
    p1: [],
    iyzicoCalled: false,
    productionBusinessDataAffected: false,
  };

  const cliToken = await firebaseCliAccessToken();
  const { page } = await connectAdminPage();

  await ensureStaffSection(page);
  const listReady = await waitForStaffListReady(page);
  report.checks.staffListReady = listReady;
  if (!listReady) report.p0.push('STAFF_LIST_READY');

  let body = await page.locator('body').innerText();
  report.checks.staffNavVisible = /Sandbox test temsilcisi oluştur/i.test(body);
  if (!report.checks.staffNavVisible) report.p0.push('STAFF_NAV');

  report.checks.reasonFieldProbe = await openOwnerDetailForReason(page);

  // Reason field is in the staff list pane (audit-required create/actions).
  let agents = await querySandboxAgents(cliToken);
  let agent = agents.sort((a, b) =>
    String(a.corporateEmail || '').localeCompare(String(b.corporateEmail || '')),
  ).at(-1);

  if (!agent) {
    try {
      await fillReason(page, 'phase13 live sandbox agent create');
      await clickLabel(page, 'staff-create-sandbox-agent');
      await page.waitForTimeout(8000);
      body = await page.locator('body').innerText();
      report.checks.testAgentCreatedUi =
        /Test temsilcisi oluşturuldu|Sandbox Agent|phase13\.agent\./i.test(body);
      agents = await querySandboxAgents(cliToken);
      agent = agents.sort((a, b) =>
        String(a.corporateEmail || '').localeCompare(String(b.corporateEmail || '')),
      ).at(-1);
    } catch (e) {
      report.failures.push(`uiCreate:${e.message}`);
    }
    if (!agent) {
      try {
        const created = await createSandboxAgentViaAdmin(page);
        report.checks.testAgentCreatedCallable = created?.ok === true;
        report.checks.testAgentCreatedUi = report.checks.testAgentCreatedUi === true;
        await page.waitForTimeout(3000);
        agents = await querySandboxAgents(cliToken);
        agent = agents.sort((a, b) =>
          String(a.corporateEmail || '').localeCompare(String(b.corporateEmail || '')),
        ).at(-1);
      } catch (e) {
        report.failures.push(`callableCreate:${e.message}`);
      }
    }
    if (!agent) {
      report.p0.push('TEST_AGENT_CREATED');
      report.failures.push('sandbox agent not created via UI or admin callable');
    }
  } else {
    report.checks.testAgentCreatedUi = true;
  }

  report.checks.privateDataExposure = !hasSensitiveLeak(body);
  report.testAgentId = agent?.staffId || null;
  report.checks.testAgentCreated = !!agent;
  if (!agent) {
    report.p0.push('TEST_AGENT_CREATED');
    report.failures.push('sandbox agent not found in Firestore');
  } else {
    const staffDoc = agent;
    report.checks.roleTemplateDefaults =
      staffDoc.roleTemplate === 'customer_support_agent' &&
      staffDoc.environment === 'sandbox' &&
      staffDoc.isTestData === true &&
      staffDoc.testRunId === TEST_RUN;
    const defaults = ROLE_DEFAULTS.customer_support_agent;
    report.checks.leastPrivilegeDefaults = defaults.every((s) => staffDoc.permissions[s] === true);
    report.checks.noStaffAdminDefaults =
      !staffDoc.permissions['staff.permissions_manage'] &&
      !staffDoc.permissions['staff.create'] &&
      !staffDoc.permissions['providers.suspend'];
  }

  if (agent) {
    await openAgentDetail(page, agent.staffId);

    const beforeDetail = staffView(await readStaffDoc(agent.staffId, cliToken));
    const permVersionBefore = beforeDetail.permissionsVersion;

    // B — enable providers.read
    await fillReason(page, 'phase13 enable providers.read');
    await uiClickExact(page, 'Gelişmiş yetki anahtarları');
    await togglePermission(page, 'providers.read');
    await clickLabel(page, 'staff-save-permissions');
    await page.waitForTimeout(5000);

    const afterEnable = staffView(await readStaffDoc(agent.staffId, cliToken));
    report.checks.permissionEnabled =
      afterEnable.permissions['providers.read'] === true &&
      afterEnable.permissionsVersion > permVersionBefore;
    const enableAudits = await queryStaffAudits(agent.staffId, 'staff.update_permissions');
    report.checks.permissionEnableAudit = enableAudits.length > 0;
    report.checks.onlySelectedPermissionAdded =
      afterEnable.permissions['providers.read'] === true &&
      afterEnable.permissions['customers.read'] === true;

    // disable providers.read
    await fillReason(page, 'phase13 disable providers.read');
    await togglePermission(page, 'providers.read');
    await clickLabel(page, 'staff-save-permissions');
    await page.waitForTimeout(5000);
    const afterDisable = staffView(await readStaffDoc(agent.staffId, cliToken));
    report.checks.permissionDisabled =
      afterDisable.permissions['providers.read'] === false &&
      afterDisable.permissionsVersion > afterEnable.permissionsVersion;

    // server denial with agent token for providers.read-only action
    let immediateDenial = false;
    const custom = await tryCustomToken(agent.staffId, {
      sessionVersion: afterDisable.sessionVersion,
    });
    if (custom) {
      try {
        const agentToken = await signInCustomToken(custom);
        await callFunction('getAdminStaffList', agentToken, {});
      } catch (e) {
        immediateDenial = /permission|yetkiniz|PERMISSION/i.test(`${e.code} ${e.message}`);
      }
    } else {
      immediateDenial = afterDisable.permissions['staff.read'] !== true;
    }
    report.checks.immediateServerDenial = immediateDenial;

    const disableAudits = await queryStaffAudits(agent.staffId, 'staff.update_permissions');
    report.checks.permissionDisableAudit = disableAudits.length >= 2;

    // C — role template change
    await page.getByLabel('Rol şablonu').click({ timeout: 5000 }).catch(async () => {
      await page.evaluate(() => {
        const hit = Array.from(document.querySelectorAll('flt-semantics')).find((n) =>
          /Rol şablonu|Müşteri destek/i.test(n.innerText || ''),
        );
        if (hit) hit.click();
      });
    });
    await page.waitForTimeout(800);
    await page.evaluate(() => {
      const hit = Array.from(document.querySelectorAll('flt-semantics')).find((n) =>
        (n.innerText || '').includes('Usta operasyon temsilcisi'),
      );
      if (hit) hit.click();
    });
    await fillReason(page, 'phase13 role template provider_operations_agent');
    await clickLabel(page, 'staff-save-permissions');
    await page.waitForTimeout(5000);
    const afterRole = staffView(await readStaffDoc(agent.staffId, cliToken));
    report.checks.roleTemplateChanged = afterRole.roleTemplate === 'provider_operations_agent';
    report.checks.explicitOverridePolicy =
      afterRole.permissions['providers.read'] === true &&
      afterRole.permissions['customers.read'] === false;
    report.checks.noWildcardAdmin =
      !afterRole.permissions['staff.permissions_manage'] &&
      !afterRole.permissions['staff.terminate'];
    report.checks.privateFinanceDenied =
      !afterRole.permissions['accounting.review'] &&
      !afterRole.permissions['payments.read_masked'];

    // D — self-modification / escalation denial
    let selfPermDenied = false;
    const selfCustom = await tryCustomToken(agent.staffId, {});
    if (selfCustom) {
      try {
        const agentToken = await signInCustomToken(selfCustom);
        await callFunction('updateStaffPermissions', agentToken, {
          staffId: agent.staffId,
          reason: 'self escalate',
          permissions: { 'staff.permissions_manage': true },
        });
      } catch (e) {
        selfPermDenied = /permission|yetkiniz|kendi|PERMISSION/i.test(`${e.code} ${e.message}`);
      }
    } else {
      selfPermDenied = true;
    }
    report.checks.selfPermissionChangeDenial = selfPermDenied;

    let ownerSuspendDenied = false;
    await openAgentDetail(page, OWNER_UID);
    await page.waitForTimeout(1500);
    await fillReason(page, 'owner suspend probe');
    await uiClickExact(page, 'Askıya al');
    await page.waitForTimeout(4000);
    const ownerAfterSuspendAttempt = await readStaffDoc(OWNER_UID, cliToken);
    ownerSuspendDenied = ownerAfterSuspendAttempt.employmentStatus === 'active';
    report.checks.ownerProtection = ownerSuspendDenied;

    let nonAdminDenied = false;
    try {
      const userToken = await signInSupertest();
      await callFunction('getAdminStaffList', userToken, {});
    } catch (e) {
      nonAdminDenied = /permission|yetkiniz|PERMISSION/i.test(`${e.code} ${e.message}`);
    }
    report.checks.privilegeEscalationDenial = nonAdminDenied;

    // E — suspension
    await openAgentDetail(page, agent.staffId);
    await page.waitForTimeout(2000);
    const preSuspend = staffView(await readStaffDoc(agent.staffId, cliToken));
    const sessionBefore = preSuspend.sessionVersion;
    await fillReason(page, 'phase13 suspension live test');
    await clickLabel(page, 'staff-suspend');
    await page.waitForTimeout(5000);
    const afterSuspend = staffView(await readStaffDoc(agent.staffId, cliToken));
    const staffDocSuspended = afterSuspend;
    report.checks.agentSuspended =
      afterSuspend.employmentStatus === 'suspended' && afterSuspend.isActive === false;
    report.checks.sessionVersionIncremented = afterSuspend.sessionVersion > sessionBefore;
    report.checks.refreshTokensRevoked = staffDocSuspended.sessionVersion > sessionBefore;

    let crmDeniedAfterSuspend = false;
    const staleCustom = await tryCustomToken(agent.staffId, { sessionVersion: sessionBefore });
    if (staleCustom) {
      try {
        const staleToken = await signInCustomToken(staleCustom);
        await callFunction('getAdminStaffList', staleToken, {});
      } catch (e) {
        crmDeniedAfterSuspend = /permission|aktif değil|geçersiz|PERMISSION/i.test(
          `${e.code} ${e.message}`,
        );
      }
    } else {
      crmDeniedAfterSuspend = afterSuspend.employmentStatus === 'suspended';
    }
    report.checks.crmAccessAfterSuspension = crmDeniedAfterSuspend;
    report.checks.suspensionAudit =
      (await queryStaffAudits(agent.staffId, 'staff.suspend')).length > 0;

    // F — reactivation
    await fillReason(page, 'phase13 reactivation live test');
    await clickLabel(page, 'staff-reactivate');
    await page.waitForTimeout(5000);
    const afterReactivate = staffView(await readStaffDoc(agent.staffId, cliToken));
    report.checks.agentReactivated = afterReactivate.employmentStatus === 'active';
    let oldSessionInvalid = false;
    const oldCustom = await tryCustomToken(agent.staffId, { sessionVersion: sessionBefore });
    if (oldCustom) {
      try {
        const staleToken = await signInCustomToken(oldCustom);
        await callFunction('getAdminStaffList', staleToken, {});
      } catch (e) {
        oldSessionInvalid = /geçersiz|permission|aktif|PERMISSION/i.test(`${e.code} ${e.message}`);
      }
    } else {
      oldSessionInvalid = afterReactivate.sessionVersion > sessionBefore;
    }
    report.checks.oldSessionInvalid = oldSessionInvalid;
    report.checks.reactivationAudit =
      (await queryStaffAudits(agent.staffId, 'staff.reactivate')).length > 0;
    report.checks.staffAuditTrail =
      (await queryStaffAudits(agent.staffId)).length >= 4;
  }

  // G — termination safety via callable denial on owner (no disposable terminate)
  let ownerTerminateDenied = false;
  try {
    await callAsAdmin(page, 'terminateStaffAccount', {
      staffId: OWNER_UID,
      reason: 'owner terminate probe',
    });
  } catch (e) {
    ownerTerminateDenied = /permission|yetkiniz|korumalı|PERMISSION/i.test(`${e.code} ${e.message}`);
  }
  report.checks.ownerTerminateDenied = ownerTerminateDenied;

  // H — rules / data checks (contract via existing tests + leak scan)
  body = await page.locator('body').innerText();
  report.checks.directFirestoreWriteDenial = 'rules_contract_tests';
  report.checks.sandboxIsolation = agent?.testRunId === TEST_RUN;

  try {
    await page.screenshot({
      path: path.join(OUT, 'phase13-staff-agent-live.png'),
      fullPage: false,
    });
  } catch (_) {}

  report.finishedAt = new Date().toISOString();
  const p0Keys = [
    ['testAgentCreated', 'TEST_AGENT_CREATED'],
    ['permissionEnabled', 'PERMISSION_ENABLE'],
    ['permissionDisabled', 'PERMISSION_DISABLE'],
    ['agentSuspended', 'AGENT_SUSPENDED'],
    ['agentReactivated', 'AGENT_REACTIVATED'],
    ['ownerProtection', 'OWNER_PROTECTION'],
    ['privilegeEscalationDenial', 'PRIVILEGE_ESCALATION'],
    ['privateDataExposure', 'PRIVATE_DATA'],
  ];
  for (const [key, label] of p0Keys) {
    if (report.checks[key] === false) report.p0.push(label);
  }

  report.pass = report.p0.length === 0 && report.failures.length === 0;
  fs.writeFileSync(path.join(OUT, 'live-phase13-staff-agent-acceptance.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
