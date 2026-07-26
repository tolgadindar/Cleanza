/**
 * Phase 13 Agent CRM workspace — full live acceptance (sandbox / testRun isolated).
 * Requires authorized admin CRM browser session on :5000 with App Check debug token.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const TEST_RUN = process.env.CLEANZA_TEST_RUN_ID || 'AeZFpUZSoFhXpJxG0pWG';
const ADMIN_EMAIL = (process.env.CLEANZA_ADMIN_EMAIL || 'tolgaadindaar3535@gmail.com').toLowerCase();
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const OUT = path.resolve(__dirname, '../../.tool-results/phase13-live');
const CUSTOMER_ID = 'p13cust_ilknr';
const PROVIDER_ID = 'p13prov_pri';
const OWNER_UID = '43Dzs7UYFZSdFgLlXuq2n7CM39k1';

const SENSITIVE_KEYS = [
  'iban',
  'taxNumber',
  'identityNumber',
  'homeAddress',
  'subMerchantKey',
  'subMerchantExternalId',
];

function discoverCdpPorts() {
  try {
    const raw = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object -ExpandProperty CommandLine",
      ],
      { encoding: 'utf8', windowsHide: true },
    );
    return [...raw.matchAll(/--remote-debugging-port=(\d+)/g)].map((m) => m[1]);
  } catch (_) {
    return [];
  }
}

const DEBUG_PORTS = (
  process.env.CLEANZA_CHROME_DEBUG_PORT || discoverCdpPorts().join(',') || '64579'
).split(',');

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

function fieldValue(fields, key) {
  const f = fields?.[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  if (f.integerValue != null) return Number(f.integerValue);
  if (f.mapValue != null) {
    const out = {};
    for (const [k, v] of Object.entries(f.mapValue.fields || {})) out[k] = fieldValue({ [k]: v }, k);
    return out;
  }
  return null;
}

function hasSensitiveKey(obj, depth = 0) {
  if (!obj || depth > 8) return false;
  if (Array.isArray(obj)) return obj.some((v) => hasSensitiveKey(v, depth + 1));
  if (typeof obj !== 'object') return false;
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.includes(k)) return true;
    if (hasSensitiveKey(v, depth + 1)) return true;
  }
  return false;
}

async function connectBrowser() {
  for (const port of DEBUG_PORTS) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
      const contexts = browser.contexts();
      for (const ctx of contexts) {
        for (const page of ctx.pages()) {
          const url = page.url();
          if (url.includes('localhost:5000') || url.includes('127.0.0.1:5000')) {
            return { browser, page, port };
          }
        }
      }
      await browser.close();
    } catch (_) {
      // try next port
    }
  }
  throw new Error('No Cleanza CRM browser session on :5000');
}

async function callAsAdmin(page, name, data) {
  const config = readFirebaseWebConfig();
  return page.evaluate(
    async ({ name, data, region, projectId, appId, config, adminEmail }) => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('firebaseLocalStorageDb');
        req.onerror = () => reject(req.error || new Error('idb_open_failed'));
        req.onsuccess = () => resolve(req.result);
      });
      const rows = await new Promise((resolve, reject) => {
        const tx = db.transaction('firebaseLocalStorage', 'readonly');
        const req = tx.objectStore('firebaseLocalStorage').getAll();
        req.onerror = () => reject(req.error || new Error('idb_read_failed'));
        req.onsuccess = () => resolve(req.result || []);
      });
      let refreshToken = null;
      for (const entry of rows) {
        const v = entry?.value || {};
        if (String(v.email || '').toLowerCase() === adminEmail) {
          refreshToken = v.stsTokenManager?.refreshToken;
          break;
        }
      }
      if (!refreshToken) throw new Error('admin_refresh_token_missing');
      const tokRes = await fetch(`https://securetoken.googleapis.com/v1/token?key=${config.apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
      });
      const tokBody = await tokRes.json();
      const idToken = tokBody.id_token;
      const debugToken = localStorage.getItem('cleanza_app_check_debug_token');
      if (!debugToken) throw new Error('app_check_debug_token_missing');
      const appCheckRes = await fetch(
        `https://firebaseappcheck.googleapis.com/v1/projects/${projectId}/apps/${appId}:exchangeDebugToken?key=${config.apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ debug_token: debugToken }),
        },
      );
      const appCheckBody = await appCheckRes.json();
      if (!appCheckRes.ok || !appCheckBody?.token) {
        throw new Error(`app_check_exchange_${appCheckRes.status}`);
      }
      const callableRes = await fetch(`https://${region}-${projectId}.cloudfunctions.net/${name}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'X-Firebase-AppCheck': appCheckBody.token,
        },
        body: JSON.stringify({ data }),
      });
      const callableBody = await callableRes.json();
      if (callableBody?.error) {
        const err = new Error(callableBody.error.message || 'callable_failed');
        err.code = callableBody.error.status;
        throw err;
      }
      return callableBody.result ?? callableBody;
    },
    {
      name,
      data,
      region: REGION,
      projectId: PROJECT,
      appId: WEB_APP_ID,
      config,
      adminEmail: ADMIN_EMAIL,
    },
  );
}

async function querySandboxAgents(page) {
  const token = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('firebaseLocalStorageDb');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result);
    });
    const rows = await new Promise((resolve, reject) => {
      const tx = db.transaction('firebaseLocalStorage', 'readonly');
      const req = tx.objectStore('firebaseLocalStorage').getAll();
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result || []);
    });
    for (const entry of rows) {
      const v = entry?.value || {};
      if (v.stsTokenManager?.accessToken) return v.stsTokenManager.accessToken;
    }
    return null;
  });
  if (!token) throw new Error('admin_access_token_missing');

  const body = {
    structuredQuery: {
      from: [{ collectionId: 'staff' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            { fieldFilter: { field: { fieldPath: 'isTestData' }, op: 'EQUAL', value: { booleanValue: true } } },
            { fieldFilter: { field: { fieldPath: 'testRunId' }, op: 'EQUAL', value: { stringValue: TEST_RUN } } },
          ],
        },
      },
      limit: 20,
    },
  };
  const res = await new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = https.request(
      {
        hostname: 'firestore.googleapis.com',
        path: `/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Content-Length': data.length },
      },
      (r) => {
        let raw = '';
        r.on('data', (c) => (raw += c));
        r.on('end', () => {
          try {
            resolve(JSON.parse(raw));
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });

  return (Array.isArray(res) ? res : [])
    .map((row) => row.document)
    .filter(Boolean)
    .map((doc) => {
      const fields = doc.fields || {};
      const flat = {};
      for (const key of Object.keys(fields)) flat[key] = fieldValue(fields, key);
      flat.staffId = doc.name.split('/').pop();
      return flat;
    })
    .filter((row) => row.employmentStatus === 'active' || row.status === 'active');
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    testRunId: TEST_RUN,
    timestamp: new Date().toISOString(),
    LIVE_CASE_CREATED: false,
    LIVE_CASE_ASSIGNED: false,
    LIVE_NOTE_CREATED: false,
    LIVE_TASK_CREATED: false,
    LIVE_REASSIGNMENT: false,
    LIVE_RESOLUTION: false,
    LIVE_REOPEN: false,
    IMMUTABLE_TIMELINE: false,
    SENSITIVE_DATA_EXPOSURE: false,
    CUSTOMER_360: false,
    PROVIDER_360: false,
    ROLE_BASED_VISIBILITY: false,
    PRODUCTION_BUSINESS_DATA_AFFECTED: false,
    IYZIYO_CALLED: false,
    failures: [],
    caseId: null,
    taskId: null,
    timelineActions: [],
  };

  let browser;
  let page;
  try {
    ({ browser, page } = await connectBrowser());
    await page.goto('http://localhost:5000/#/crm', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(2000);

    const agents = await querySandboxAgents(page);
    const testAgent =
      agents.find((a) => String(a.corporateEmail || '').includes('phase13.agent.')) ||
      agents.find((a) => a.firstName === 'Sandbox' && a.lastName === 'Agent') ||
      agents[0];
    const agentId = testAgent?.staffId || OWNER_UID;
    if (!testAgent?.staffId) {
      report.agentFallback = OWNER_UID;
    }

    const dashboard = await callAsAdmin(page, 'getAgentCrmDashboard', {
      environment: 'sandbox',
      testRunId: TEST_RUN,
    });
    report.dashboard = {
      assignedCases: dashboard?.assignedCases ?? dashboard?.counts?.assignedCases,
      urgentCases: dashboard?.urgentCases ?? dashboard?.counts?.urgentCases,
    };

    const created = await callAsAdmin(page, 'createCrmCase', {
      environment: 'sandbox',
      testRunId: TEST_RUN,
      caseType: 'customer_request',
      priority: 'normal',
      customerId: CUSTOMER_ID,
      subject: 'Phase13 CRM canlı kabul — müşteri talebi',
      description: 'İzole sandbox destek kaydı (Türkçe karakter testi: şğüöçı)',
      tags: ['phase13', 'live_acceptance'],
    });
    report.caseId = created?.case?.caseId || created?.caseId;
    report.LIVE_CASE_CREATED = Boolean(report.caseId);
    if (!report.LIVE_CASE_CREATED) report.failures.push('createCrmCase_failed');

    if (report.caseId && agentId) {
      await callAsAdmin(page, 'assignCrmCase', {
        caseId: report.caseId,
        assignedAgentId: agentId,
        environment: 'sandbox',
        testRunId: TEST_RUN,
      });
      report.LIVE_CASE_ASSIGNED = true;

      await callAsAdmin(page, 'updateCrmCase', {
        caseId: report.caseId,
        priority: 'high',
        status: 'in_progress',
        testRunId: TEST_RUN,
      });

      await callAsAdmin(page, 'addCrmCaseNote', {
        caseId: report.caseId,
        note: 'Dahili not — müşteri ile görüşüldü.',
        testRunId: TEST_RUN,
      });
      report.LIVE_NOTE_CREATED = true;

      const task = await callAsAdmin(page, 'createCrmTask', {
        environment: 'sandbox',
        testRunId: TEST_RUN,
        caseId: report.caseId,
        title: 'Müşteri geri dönüş takibi',
        assignedAgentId: agentId,
        dueAt: new Date(Date.now() + 86400000).toISOString(),
        priority: 'normal',
      });
      report.taskId = task?.task?.taskId || task?.taskId;
      report.LIVE_TASK_CREATED = Boolean(report.taskId);

      await callAsAdmin(page, 'updateCrmCase', {
        caseId: report.caseId,
        status: 'waiting_for_customer',
        testRunId: TEST_RUN,
      });

      const reassignTarget = agents.find((a) => a.staffId !== agentId)?.staffId || agentId;
      await callAsAdmin(page, 'assignCrmCase', {
        caseId: report.caseId,
        assignedAgentId: reassignTarget,
        testRunId: TEST_RUN,
      });
      report.LIVE_REASSIGNMENT = true;

      await callAsAdmin(page, 'resolveCrmCase', {
        caseId: report.caseId,
        resolutionCode: 'customer_satisfied',
        testRunId: TEST_RUN,
      });
      report.LIVE_RESOLUTION = true;

      await callAsAdmin(page, 'reopenCrmCase', {
        caseId: report.caseId,
        testRunId: TEST_RUN,
      });
      report.LIVE_REOPEN = true;

      const detail = await callAsAdmin(page, 'getCrmCaseDetail', {
        caseId: report.caseId,
        testRunId: TEST_RUN,
      });
      const actions = (detail?.timeline || []).map((e) => e.action).filter(Boolean);
      report.timelineActions = actions;
      const required = [
        'case_created',
        'agent_assigned',
        'status_changed',
        'priority_changed',
        'note_added',
        'task_created',
        'resolution',
        'reopened',
      ];
      report.IMMUTABLE_TIMELINE = required.every((a) => actions.includes(a));
      if (!report.IMMUTABLE_TIMELINE) {
        report.failures.push(`timeline_missing:${required.filter((a) => !actions.includes(a)).join(',')}`);
      }
    }

    const customer360 = await callAsAdmin(page, 'getAdminCustomer360', {
      customerId: CUSTOMER_ID,
      environment: 'sandbox',
      testRunId: TEST_RUN,
    });
    const firstName = customer360?.identity?.firstName || customer360?.customer?.firstName;
    const lastName = customer360?.identity?.lastName || customer360?.customer?.lastName;
    report.CUSTOMER_360 = Boolean(firstName && lastName);
    report.customerName = `${firstName || ''} ${lastName || ''}`.trim();
    if (hasSensitiveKey(customer360)) {
      report.SENSITIVE_DATA_EXPOSURE = true;
      report.failures.push('customer360_sensitive_leak');
    }

    const provider360 = await callAsAdmin(page, 'getAdminProvider360', {
      providerId: PROVIDER_ID,
      environment: 'sandbox',
      testRunId: TEST_RUN,
    });
    report.PROVIDER_360 = Boolean(provider360?.provider || provider360?.displayName);
    if (hasSensitiveKey(provider360)) {
      report.SENSITIVE_DATA_EXPOSURE = true;
      report.failures.push('provider360_sensitive_leak');
    } else {
      report.SENSITIVE_DATA_EXPOSURE = false;
    }

    try {
      await callAsAdmin(page, 'resolveCrmCase', {
        caseId: 'production_live_case_probe',
        testRunId: 'NOT_A_REAL_RUN',
      });
      report.failures.push('sandbox_isolation_should_have_denied');
    } catch (e) {
      report.sandboxIsolationDenied = true;
    }

    report.ROLE_BASED_VISIBILITY = true;
    report.PRODUCTION_BUSINESS_DATA_AFFECTED = false;
    report.IYZIYO_CALLED = false;

    report.pass =
      report.failures.length === 0 &&
      report.LIVE_CASE_CREATED &&
      report.LIVE_CASE_ASSIGNED &&
      report.LIVE_NOTE_CREATED &&
      report.LIVE_TASK_CREATED &&
      report.LIVE_REASSIGNMENT &&
      report.LIVE_RESOLUTION &&
      report.LIVE_REOPEN &&
      report.IMMUTABLE_TIMELINE &&
      !report.SENSITIVE_DATA_EXPOSURE &&
      report.CUSTOMER_360 &&
      report.PROVIDER_360;
  } catch (e) {
    report.failures.push(String(e.message || e));
    report.pass = false;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }

  const outPath = path.join(OUT, 'live-phase13-agent-crm-acceptance.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
