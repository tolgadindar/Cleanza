/**
 * Phase 13 emergency invitation live acceptance — Flutter UI only (CDP clicks).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const TEST_RUN = 'AeZFpUZSoFhXpJxG0pWG';
const DEBUG_PORTS = (process.env.CLEANZA_CHROME_DEBUG_PORT || '58464,64579,49317,62823').split(',');

async function connectBrowser() {
  for (const port of DEBUG_PORTS) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port.trim()}`, {
        timeout: 15000,
      });
      const page = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p.url().includes('localhost:5000'));
      if (page) return { browser, page, port: port.trim() };
      await browser.close().catch(() => {});
    } catch (_) {}
  }
  throw new Error('localhost:5000 tab missing on known CDP ports');
}

async function reopenRankingSheet(page) {
  const body = await page.locator('body').innerText();
  if (/Acil sevk sıralaması/.test(body) && (await page.getByRole('button', { name: 'Davet et' }).count()) > 0) {
    return;
  }
  await page.getByRole('button', { name: 'Acil sevk' }).click({ timeout: 15000 });
  await page.waitForTimeout(1500);
  await page.getByRole('textbox', { name: /Acil iş kimliği/i }).fill(IDS.jobEmergency);
  await page.getByRole('button', { name: 'Sırala' }).click();
  await page.waitForTimeout(15000);
}

async function waitForInvitationAudit(token, targetId, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const audits = await queryAudits(token);
    if (audits.some((a) => String(a.targetId || '').includes(targetId))) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}
const OUT = path.resolve(__dirname, '../../.tool-results/phase13-live');

const IDS = {
  provPrimary: 'p13prov_pri',
  provBackup1: 'p13prov_b1',
  provBackup2: 'p13prov_b2',
  provFullCap: 'p13prov_full',
  jobEmergency: 'p13job_emrg',
};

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

async function deleteSandboxInvitation(token) {
  const id = `${IDS.jobEmergency}_${IDS.provPrimary}`;
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/emergencyAdminInvitations/${id}`;
  return requestJson('DELETE', url, null, { Authorization: `Bearer ${token}` });
}

async function readInvitation(token) {
  const id = `${IDS.jobEmergency}_${IDS.provPrimary}`;
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/emergencyAdminInvitations/${id}`;
  return requestJson('GET', url, null, { Authorization: `Bearer ${token}` });
}

async function queryAudits(token) {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`;
  const body = {
    structuredQuery: {
      from: [{ collectionId: 'adminAuditEvents' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'action' },
          op: 'EQUAL',
          value: { stringValue: 'emergency_invitation_sent' },
        },
      },
      limit: 25,
    },
  };
  const res = await requestJson('POST', url, body, { Authorization: `Bearer ${token}` });
  return (Array.isArray(res.body) ? res.body : [])
    .map((row) => row.document)
    .filter(Boolean)
    .map((doc) => {
      const fields = doc.fields || {};
      const flat = {};
      for (const [k, v] of Object.entries(fields)) {
        flat[k] = v.stringValue ?? v.booleanValue ?? v.integerValue ?? v.nullValue ?? v;
      }
      return { id: doc.name.split('/').pop(), ...flat };
    })
    .filter((row) => row.testRunId === TEST_RUN);
}

function sensitivePatterns() {
  return [
    /PHASE13_PRIVATE_HOME/,
    /PRIVATE_HOME_SHOULD_NOT_LEAK/,
    /@test\.cleanza\.local/,
    /\+90555\d{6}/,
    /taxNumber/i,
    /iban/i,
    /identityNumber/i,
  ];
}

function countSensitive(text) {
  return sensitivePatterns().reduce((n, p) => n + (String(text).match(p) || []).length, 0);
}

async function uiClickSemantics(page, matcher) {
  return page.evaluate((fnSource) => {
    const matcher = eval(fnSource);
    const nodes = Array.from(document.querySelectorAll('flt-semantics'));
    const hit = nodes.find((node) => matcher((node.innerText || '').trim()));
    if (!hit) return false;
    hit.click();
    return true;
  }, matcher.toString());
}

async function adminSessionReady(page) {
  const body = await page.locator('body').innerText();
  if (/tolgaadindaar3535@gmail.com/i.test(body)) return true;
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
    return rows.some((row) => {
      if (!String(row.fbase_key || '').includes('authUser')) return false;
      const raw = row.value;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return String(parsed?.email || '').toLowerCase() === 'tolgaadindaar3535@gmail.com';
    });
  });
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

async function waitForCrmShell(page, timeoutMs = 180000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const body = await page.locator('body').innerText().catch(() => '');
    const sem = await page.locator('flt-semantics').count().catch(() => 0);
    if (/Usta Haritası|Sandbox testRunId|CRM|Dashboard|tolgaadindaar/i.test(body) || sem > 10) {
      return body;
    }
    if (sem === 0) await enableFlutterAccessibility(page);
    await page.waitForTimeout(3000);
  }
  return page.locator('body').innerText().catch(() => '');
}

async function ensureRankingSheet(page) {
  let body = await page.locator('body').innerText();
  if (!(await adminSessionReady(page))) {
    throw new Error('Authorized admin session not found in CRM shell or IndexedDB.');
  }
  if (/Acil sevk sıralaması/.test(body) && /Davet et/.test(body)) return body;

  body = await waitForCrmShell(page);
  if (!/Usta Haritası|Sandbox testRunId/i.test(body)) {
    await page.evaluate(() => {
      if (typeof window.cleanzaCrmNavigate === 'function') {
        window.cleanzaCrmNavigate('provider-map');
      } else {
        window.location.hash = '#/crm/dashboard?section=provider-map';
      }
    });
    await page.waitForTimeout(8000);
  }

  await page.getByRole('button', { name: /Usta Haritası/i }).click({ timeout: 20000 }).catch(async () => {
    await page.evaluate(() => {
      if (typeof window.cleanzaCrmNavigate === 'function') window.cleanzaCrmNavigate('provider-map');
      else window.location.hash = '#/crm/dashboard?section=provider-map';
    });
  });
  await page.waitForTimeout(8000);

  const runField = page.locator('[aria-label="Sandbox testRunId"]:not([disabled])').first();
  if (!(await runField.count())) {
    await page.getByRole('button', { name: /Usta Haritası/i }).click({ timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(3000);
  }
  if (!(await runField.count())) {
    throw new Error(
      'SESSION_RECOVERY_REQUIRED: Flutter shell not rendered in the existing Chrome tab. ' +
        'Restore the live CRM UI in the open localhost:5000 tab without signing out.',
    );
  }
  await runField.fill(TEST_RUN);
  await page.getByRole('button', { name: 'Uygula' }).click();
  await page.waitForTimeout(10000);

  await page.getByRole('button', { name: 'Acil sevk' }).click({ timeout: 15000 });
  await page.waitForTimeout(1500);
  await page.getByRole('textbox', { name: /Acil iş kimliği/i }).fill(IDS.jobEmergency);
  await page.getByRole('button', { name: 'Sırala' }).click();
  await page.waitForTimeout(15000);
  return page.locator('body').innerText();
}

async function waitForSnack(page, pattern, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const snap = await page.accessibility.snapshot();
    const names = [];
    const walk = (node) => {
      if (!node) return;
      if (node.name) names.push(node.name);
      for (const child of node.children || []) walk(child);
    };
    walk(snap);
    const merged = names.join('\n');
    if (pattern.test(merged)) return true;
    try {
      await page.getByText(pattern).first.waitFor({ state: 'visible', timeout: 500 });
      return true;
    } catch (_) {}
    await page.waitForTimeout(400);
  }
  return false;
}

async function semanticsText(page) {
  const snap = await page.accessibility.snapshot();
  const texts = [];
  const walk = (node) => {
    if (!node) return;
    if (node.name) texts.push(node.name);
    for (const child of node.children || []) walk(child);
  };
  walk(snap);
  return texts.join('\n');
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  let token = null;
  try {
    token = await firebaseCliAccessToken();
    await deleteSandboxInvitation(token);
  } catch (e) {
    console.warn('sandbox invitation reset skipped:', e.message);
  }
  const report = { testRunId: TEST_RUN, ids: IDS, checks: {}, failures: [] };

  const { page, port } = await connectBrowser();
  report.cdpPort = port;

  let shellText = await page.locator('body').innerText().catch(() => '');
  if (!/Cleanza|CRM|Dashboard|tolgaadindaar|Usta Haritası/i.test(shellText)) {
    await enableFlutterAccessibility(page);
    await page.evaluate(() => {
      if (!window.location.hash.includes('/crm/')) {
        window.location.hash = '#/crm/dashboard?section=provider-map';
      }
    });
    shellText = await waitForCrmShell(page);
  }

  if (!(await adminSessionReady(page))) {
    throw new Error('AUTHORIZED_ADMIN_REQUIRED: select tolgaadindaar3535@gmail.com in the open Chrome tab.');
  }

  const body = await ensureRankingSheet(page);
  const sem = await semanticsText(page);
  const merged = `${body}\n${sem}`;
  const inviteButtons = page.getByRole('button', { name: 'Davet et' });
  const inviteCount = await inviteButtons.count();
  report.checks.emergencyUiLoaded = /Acil sevk sıralaması/.test(merged);
  report.checks.primaryVisible =
    /P13 Primary|rank 1/i.test(merged) || inviteCount >= 1;
  report.checks.backup1Visible =
    /P13 Backup One|rank 2/i.test(merged) || inviteCount >= 2;
  report.checks.backup2Visible =
    /P13 Backup Two|rank 3/i.test(merged) || inviteCount >= 3;
  report.checks.threeInviteButtons = inviteCount >= 3;
  report.checks.fullCapacityExcluded =
    /FULL_CAPACITY/.test(merged) && !/rank[\s\S]*P13 Full Capacity/i.test(merged);
  report.checks.fullCapacityExclusionReason = /FULL_CAPACITY/.test(merged);
  report.checks.addressExposure = countSensitive(merged);
  report.checks.sensitiveDataExposure = countSensitive(merged);
  report.bodySample = merged.slice(0, 2500);
  report.checks.inviteButtonCount = inviteCount;

  if (inviteCount < 1) {
    report.failures.push('no Davet et button');
  } else {
    await inviteButtons.first().click({ timeout: 10000 });
    report.checks.firstInvitation = await waitForSnack(page, /Acil davet gönderildi/i);
    report.checks.successSemantics = /Acil davet gönderildi/i.test(await semanticsText(page));
    if (!report.checks.firstInvitation) report.failures.push('first invitation snackbar missing');

    const doc = token ? await readInvitation(token) : { status: 0 };
    report.checks.invitationRecord = doc.status === 200;
    report.checks.invitationRecordCount = doc.status === 200 ? 1 : 0;

    const auditTarget = `${IDS.jobEmergency}_${IDS.provPrimary}`;
    const auditsBefore = token ? await queryAudits(token) : [];
    report.checks.invitationAudit = token
      ? await waitForInvitationAudit(token, auditTarget)
      : auditsBefore.some((a) => String(a.targetId || '').includes(auditTarget));

    await reopenRankingSheet(page);
    const duplicateButtons = page.getByRole('button', { name: 'Davet et' });
    await duplicateButtons.first().click({ timeout: 10000 }).catch(() => {});
    report.checks.duplicateAttempt = await waitForSnack(
      page,
      /Davet yinelenemedi|artık uygun değil|daha önce/i,
    );
    report.checks.duplicateSemantics = /Davet yinelenemedi|artık uygun değil/i.test(
      await semanticsText(page),
    );
    if (!report.checks.duplicateAttempt) report.failures.push('duplicate denial snackbar missing');

    const docAfter = token ? await readInvitation(token) : { status: 0 };
    report.checks.duplicateRecordCreated = token
      ? (await queryAudits(token)).length > auditsBefore.length
      : false;
    const auditsAfter = token ? await queryAudits(token) : auditsBefore;
    report.checks.duplicateAuditCountUnchanged = auditsAfter.length === auditsBefore.length;
  }

  fs.writeFileSync(path.join(OUT, 'emergency-invitation-live.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
