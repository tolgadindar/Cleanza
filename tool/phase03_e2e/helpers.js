/**
 * Shared Flutter-web release E2E helpers (port 5001 by default).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || '';
const BASE = process.env.CLEANZA_E2E_BASE || 'http://127.0.0.1:5001';
const EVIDENCE = path.resolve(__dirname, '../../.tool-results/phase03-live');

function requirePassword() {
  if (!PASSWORD.trim()) {
    throw new Error('CLEANZA_SUPERTEST_PASSWORD required');
  }
  return PASSWORD;
}

function readWebApiKey() {
  const text = fs.readFileSync(
    path.join(__dirname, '../../lib/firebase_options.dart'),
    'utf8',
  );
  const m = text.match(/apiKey:\s*'([^']+)'/);
  if (!m) throw new Error('apiKey missing');
  return m[1];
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
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(JSON.stringify(parsed).slice(0, 400)));
            return;
          }
          resolve(parsed);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https
      .get(
        { hostname: u.hostname, path: u.pathname + u.search, headers },
        (res) => {
          let raw = '';
          res.on('data', (c) => (raw += c));
          res.on('end', () => {
            let parsed = raw;
            try {
              parsed = JSON.parse(raw);
            } catch (_) {}
            if (res.statusCode && res.statusCode >= 400) {
              reject(new Error(JSON.stringify(parsed).slice(0, 400)));
              return;
            }
            resolve(parsed);
          });
        },
      )
      .on('error', reject);
  });
}

function field(fields, key) {
  const f = fields && fields[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  if (f.integerValue != null) return Number(f.integerValue);
  if (f.nullValue !== undefined) return null;
  return null;
}

async function authSession() {
  const apiKey = readWebApiKey();
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: requirePassword(), returnSecureToken: true },
  );
  return { uid: signIn.localId, token: signIn.idToken, apiKey };
}

async function listCustomerJobs(session) {
  const q = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    {
      structuredQuery: {
        from: [{ collectionId: 'jobs' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'customerId' },
            op: 'EQUAL',
            value: { stringValue: session.uid },
          },
        },
        limit: 100,
      },
    },
    { Authorization: `Bearer ${session.token}` },
  );
  return (Array.isArray(q) ? q : [])
    .filter((x) => x.document)
    .map((x) => {
      const name = x.document.name;
      const id = name.split('/').pop();
      const f = x.document.fields || {};
      return {
        id,
        name,
        status: field(f, 'status'),
        discoveryStatus: field(f, 'discoveryStatus'),
        isTestData: field(f, 'isTestData') === true,
        paymentStatus: field(f, 'paymentStatus'),
        title: field(f, 'title') || field(f, 'serviceName'),
      };
    });
}

async function countCustomerJobs(session) {
  return (await listCustomerJobs(session)).length;
}

async function countDiscoveryOperatorRequests(session, jobName) {
  try {
    const url = jobName.startsWith('http')
      ? `${jobName}/discoveryOperatorRequests`
      : `https://firestore.googleapis.com/v1/${jobName}/discoveryOperatorRequests`;
    const sub = await getJson(url, {
      Authorization: `Bearer ${session.token}`,
    });
    return Array.isArray(sub.documents) ? sub.documents.length : 0;
  } catch (_) {
    return 0;
  }
}

async function countPaymentsForCustomer(session) {
  const q = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    {
      structuredQuery: {
        from: [{ collectionId: 'payments' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'customerId' },
            op: 'EQUAL',
            value: { stringValue: session.uid },
          },
        },
        limit: 100,
      },
    },
    { Authorization: `Bearer ${session.token}` },
  ).catch(() => []);
  return (Array.isArray(q) ? q : []).filter((x) => x.document).length;
}

async function callCallable(session, name, data = {}) {
  return postJson(
    `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
    { data },
    { Authorization: `Bearer ${session.token}` },
  );
}

async function setActiveTestPersona(session, personaStorageValue) {
  return patchUserFields(
    session,
    {
      activeTestPersona: { stringValue: personaStorageValue },
      updatedAt: { timestampValue: new Date().toISOString() },
    },
    ['activeTestPersona', 'updatedAt'],
  );
}

/** Firestore document PATCH helper. */
async function patchUserFields(session, fields, fieldPaths) {
  const mask = fieldPaths
    .map((p) => `updateMask.fieldPaths=${encodeURIComponent(p)}`)
    .join('&');
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}?${mask}`;
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify({ fields });
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
          Authorization: `Bearer ${session.token}`,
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
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(JSON.stringify(parsed).slice(0, 400)));
            return;
          }
          resolve(parsed);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function softReload(page) {
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4000);
}

async function userPointers(session) {
  const user = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = user.fields || {};
  return {
    activeSuperTestRunId: field(f, 'activeSuperTestRunId') ? 'SET' : null,
    activeCustomerJobId: field(f, 'activeCustomerJobId') ? 'SET' : null,
    hasActiveCustomerFlow: field(f, 'hasActiveCustomerFlow') === true,
    activeSuperTestPersona: field(f, 'activeSuperTestPersona') ? 'SET' : null,
  };
}

function writeEvidence(name, body) {
  fs.mkdirSync(EVIDENCE, { recursive: true });
  const scrubbed = JSON.parse(
    JSON.stringify(body, (k, v) => {
      const lk = String(k).toLowerCase();
      if (
        lk.includes('password') ||
        lk.includes('token') ||
        lk === 'uid' ||
        lk.includes('email')
      ) {
        return undefined;
      }
      return v;
    }),
  );
  const p = path.join(EVIDENCE, name);
  fs.writeFileSync(
    p,
    JSON.stringify({ ...scrubbed, writtenAt: new Date().toISOString() }, null, 2),
  );
  return p;
}

async function assertNoRawErrors(page) {
  const text = await page.evaluate(() => document.body?.innerText || '');
  const lower = text.toLowerCase();
  for (const b of [
    'permission-denied',
    'firebase_auth/',
    'cloud_firestore',
    'stack trace',
    'null check operator',
  ]) {
    if (lower.includes(b)) throw new Error(`Raw technical error: ${b}`);
  }
}

async function launchBrowser() {
  return chromium.launch({
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
}

async function openApp(page) {
  await page.goto(BASE + '/', {
    waitUntil: 'domcontentloaded',
    timeout: 120000,
  });
  await page.waitForTimeout(3500);
}

/** Workspace buttons: 0=customer, 1=provider, 2=corporate */
async function selectWorkspace(page, index) {
  const buttons = page.locator('flt-semantics[role="button"]');
  await buttons.nth(index).click({ force: true });
  await page.waitForTimeout(3500);
}

/** Flutter web ignores input.value from fill(); type into focused field. */
async function typeIntoFlutterInput(page, locator, value) {
  await locator.click({ force: true });
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(value, { delay: 15 });
}

async function loginAs(page, workspaceIndex) {
  const password = requirePassword();
  await openApp(page);
  await selectWorkspace(page, workspaceIndex);
  await page.waitForSelector('input', { timeout: 20000 });
  const emailInput = page.locator('input[aria-label*="posta"], input[type="text"]').first();
  const passInput = page.locator('input[type="password"]').first();
  await typeIntoFlutterInput(page, emailInput, EMAIL);
  await typeIntoFlutterInput(page, passInput, password);
  const submit = page.locator('flt-semantics[role="button"]').filter({
    hasText: /GİRİŞ YAP/i,
  });
  if ((await submit.count()) > 0) {
    await submit.first().click({ force: true });
  } else {
    await page.getByText(/GİRİŞ YAP/i).first().click({ force: true });
  }
  await page.waitForFunction(
    () => {
      const t = document.body?.innerText || '';
      if (/MÜŞTERİ GİRİŞİ|USTA GİRİŞİ|GİRİŞ YAP|E-posta adresi gerekli|Şifre gerekli/i.test(t)) {
        return false;
      }
      return /Ana Sayfa|Aktif İşim|Projem|Çalışma Alanı|Merhaba,/i.test(t);
    },
    { timeout: 45000 },
  );
  await assertNoRawErrors(page);
  const text = await page.evaluate(() => document.body?.innerText || '');
  if (/E-posta adresi gerekli|Şifre gerekli|hatalı şifre|yanlış/i.test(text)) {
    throw new Error('Login validation failed');
  }
}

async function screenshot(page, name) {
  fs.mkdirSync(EVIDENCE, { recursive: true });
  await page.screenshot({ path: path.join(EVIDENCE, name), fullPage: true });
  return name;
}

async function bodyText(page) {
  return page.evaluate(() => document.body?.innerText || '');
}

async function clickText(page, re) {
  await page.getByText(re).first().click({ force: true, timeout: 20000 });
  await page.waitForTimeout(1200);
}

module.exports = {
  BASE,
  EMAIL,
  EVIDENCE,
  PROJECT,
  requirePassword,
  authSession,
  listCustomerJobs,
  countCustomerJobs,
  countDiscoveryOperatorRequests,
  countPaymentsForCustomer,
  callCallable,
  setActiveTestPersona,
  userPointers,
  writeEvidence,
  assertNoRawErrors,
  launchBrowser,
  openApp,
  selectWorkspace,
  typeIntoFlutterInput,
  loginAs,
  softReload,
  screenshot,
  bodyText,
  clickText,
};
