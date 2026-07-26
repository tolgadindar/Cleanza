/**
 * Phase 18 — AI governance and İzmir pilot readiness live acceptance (sandbox/testRun only).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const TEST_RUN = process.env.CLEANZA_TEST_RUN_ID || 'AeZFpUZSoFhXpJxG0pWG';
const ADMIN_EMAIL = (process.env.CLEANZA_ADMIN_EMAIL || 'tolgaadindaar3535@gmail.com').toLowerCase();
const CUSTOMER_EMAIL = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const CUSTOMER_PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const PROVIDER_EMAIL = 'p13prov_pri@test.cleanza.local';
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const OUT = path.resolve(__dirname, '../../.tool-results/phase18-live');

function readFirebaseWebConfig() {
  const src = fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8');
  const pick = (key) => src.match(new RegExp(`${key}:\\s*'([^']+)'`))?.[1];
  return { apiKey: pick('apiKey'), projectId: pick('projectId'), appId: pick('appId') };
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
          try {
            resolve({ status: res.statusCode, body: JSON.parse(raw || '{}'), raw });
          } catch (_) {
            resolve({ status: res.statusCode, body: null, raw });
          }
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function signInWithPassword(email, password = CUSTOMER_PASSWORD) {
  const config = readFirebaseWebConfig();
  const res = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${config.apiKey}`,
    { email, password, returnSecureToken: true },
  );
  if (!res.body?.idToken) throw new Error(`password_sign_in_failed:${email}`);
  return res.body.idToken;
}

function adminSdk() {
  const admin = require(path.resolve(__dirname, '../../functions/node_modules/firebase-admin'));
  if (!admin.apps.length) {
    try {
      admin.initializeApp({ projectId: PROJECT });
    } catch (_) {
      const { applicationDefault } = require(path.resolve(
        __dirname,
        '../../functions/node_modules/firebase-admin/app',
      ));
      admin.initializeApp({ credential: applicationDefault(), projectId: PROJECT });
    }
  }
  return admin;
}

async function signInCustomToken(uid) {
  const custom = await adminSdk().auth().createCustomToken(uid);
  const config = readFirebaseWebConfig();
  const res = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${config.apiKey}`,
    { token: custom, returnSecureToken: true },
  );
  if (!res.body?.idToken) throw new Error(`custom_token_sign_in_failed:${uid}`);
  return res.body.idToken;
}

async function idTokenForEmail(email) {
  if (email.toLowerCase() === CUSTOMER_EMAIL.toLowerCase()) {
    return signInWithPassword(CUSTOMER_EMAIL, CUSTOMER_PASSWORD);
  }
  if (email.toLowerCase() === PROVIDER_EMAIL.toLowerCase()) {
    try {
      return await signInWithPassword(PROVIDER_EMAIL, CUSTOMER_PASSWORD);
    } catch (_) {
      return signInCustomToken('p13prov_pri');
    }
  }
  if (email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
    return signInCustomToken('43Dzs7UYFZSdFgLlXuq2n7CM39k1');
  }
  const user = await adminSdk().auth().getUserByEmail(email.toLowerCase());
  return signInCustomToken(user.uid);
}

async function callCallable(name, data, idToken) {
  const res = await postJson(
    `https://${REGION}-${PROJECT}.cloudfunctions.net/${name}`,
    { data },
    { Authorization: `Bearer ${idToken}` },
  );
  if (res.body?.error) {
    const err = new Error(res.body.error.message || 'callable_failed');
    err.code = res.body.error.status;
    throw err;
  }
  return res.body?.result ?? res.body;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const results = [];
  let customerToken;
  let adminToken;
  try {
    customerToken = await idTokenForEmail(CUSTOMER_EMAIL);
  } catch (e) {
    throw new Error(`customer_auth_failed:${e.message || e}`);
  }
  try {
    adminToken = await idTokenForEmail(ADMIN_EMAIL);
  } catch (e) {
    results.push({
      id: 'auth-admin',
      label: 'admin custom token (ADC required)',
      pass: false,
      error: String(e.message || e),
      skipped: true,
    });
    console.warn(`WARN admin auth unavailable: ${e.message || e}`);
  }

  async function step(id, label, fn, { requiresAdmin = false } = {}) {
    if (requiresAdmin && !adminToken) {
      results.push({ id, label, pass: false, skipped: true, error: 'admin_token_unavailable' });
      console.warn(`SKIP ${id} ${label} (admin token unavailable)`);
      return;
    }
    try {
      const detail = await fn();
      results.push({ id, label, pass: true, detail });
      console.log(`PASS ${id} ${label}`);
    } catch (e) {
      results.push({
        id,
        label,
        pass: false,
        skipped: Boolean(e.skipped),
        error: String(e.message || e),
      });
      if (e.skipped) console.warn(`SKIP ${id} ${label} (${e.message || e})`);
      else console.error(`FAIL ${id} ${label}: ${e.message || e}`);
    }
  }

  let conversationId;
  let moderationEventId;

  await step('01', 'customer ambiguous draft', async () => {
    const r = await callCallable(
      'createCustomerAiDraft',
      {
        description: 'Belirsiz temizlik ihtiyacım var, detayları tam bilmiyorum',
        city: 'İzmir',
        district: 'Bornova',
        environment: 'sandbox',
        testRunId: TEST_RUN,
      },
      customerToken,
    );
    assert(r.conversationId, 'missing conversationId');
    assert(r.clarifyingQuestion || r.assistantMessage, 'missing assistant response');
    assert(r.isBindingPrice === false, 'binding price leaked');
    conversationId = r.conversationId;
    return { conversationId };
  });

  await step('02', 'continue draft', async () => {
    const r = await callCallable(
      'continueCustomerAiDraft',
      { conversationId, answer: 'Bornova' },
      customerToken,
    );
    assert(r.draft, 'missing draft');
    return { district: r.draft.serviceDistrict };
  });

  await step('03', 'confirm requires explicit flag', async () => {
    let denied = false;
    try {
      await callCallable('confirmCustomerAiDraft', { conversationId }, customerToken);
    } catch (e) {
      denied = true;
    }
    assert(denied, 'unconfirmed draft should be denied');
    return { denied };
  });

  await step('04', 'large estimate non-binding', async () => {
    const r = await callCallable(
      'createCustomerAiDraft',
      {
        description: 'Geniş kapsamlı belirsiz tadilat',
        city: 'İzmir',
        district: 'Bornova',
        priceRangeText: '10.000 TL – 100.000 TL',
        isLargeUncertain: true,
        environment: 'sandbox',
        testRunId: TEST_RUN,
      },
      customerToken,
    );
    assert(r.draft?.discoveryRequired === true || r.draft?.isBindingPrice === false, 'binding leak');
    assert(String(r.assistantMessage || '').toLowerCase().includes('tahmin'), 'missing estimate disclaimer');
    return { isBindingPrice: r.isBindingPrice };
  });

  await step('05', 'provider brief sanitized', async () => {
    let providerToken;
    try {
      providerToken = await idTokenForEmail(PROVIDER_EMAIL);
    } catch (e) {
      const err = new Error(`provider_auth_unavailable:${e.message || e}`);
      err.skipped = true;
      throw err;
    }
    const r = await callCallable(
      'getProviderAiBrief',
      { environment: 'sandbox', testRunId: TEST_RUN },
      providerToken,
    );
    assert(r.todaySummary, 'missing brief');
    assert(!JSON.stringify(r).includes('0555'), 'phone leaked');
    return { keys: Object.keys(r) };
  });

  await step('06', 'agent copilot summary', async () => {
    const r = await callCallable('getAgentAiCaseSummary', { caseId: 'demo', slaRisk: true }, adminToken);
    assert(r.ozet && r.onerilenSonrakiAdim, 'missing copilot sections');
    return { sections: Object.keys(r) };
  }, { requiresAdmin: true });

  await step('07', 'agent cannot approve refund recommendation', async () => {
    const r = await callCallable(
      'getAgentAiNextAction',
      { recommendationType: 'approve_refund', requiredPermission: 'refunds.approve' },
      adminToken,
    );
    assert(r.ok === false, 'refund recommendation should be rejected');
    return { ok: r.ok, reason: r.reason };
  }, { requiresAdmin: true });

  await step('08', 'safe message moderation', async () => {
    const r = await callCallable(
      'moderatePlatformMessage',
      { message: 'Merhaba, yarın gelebilir misiniz?', environment: 'sandbox', testRunId: TEST_RUN },
      customerToken,
    );
    assert(r.allowed === true, 'safe message blocked');
    return { action: r.action };
  });

  await step('09', 'phone bypass blocked', async () => {
    const r = await callCallable(
      'moderatePlatformMessage',
      { message: 'WhatsApp tan yazalım, numaram 05551234567', environment: 'sandbox', testRunId: TEST_RUN },
      customerToken,
    );
    assert(r.allowed === false || r.action === 'block_message' || r.action === 'redact_sensitive_part', 'bypass allowed');
    moderationEventId = r.moderationEventId;
    return { action: r.action };
  });

  await step('10', 'threat urgent workflow', async () => {
    const r = await callCallable(
      'moderatePlatformMessage',
      { message: 'Seni öldürürüm', environment: 'sandbox', testRunId: TEST_RUN },
      customerToken,
    );
    assert(r.action === 'create_urgent_case' || r.allowed === false, 'threat not escalated');
    return { action: r.action };
  });

  await step('11', 'moderation review audited', async () => {
    assert(moderationEventId, 'missing moderation event');
    const r = await callCallable(
      'reviewModerationEvent',
      { eventId: moderationEventId, decision: 'reviewed', reason: 'phase18 live test' },
      adminToken,
    );
    assert(r.ok === true, 'review failed');
    return r;
  }, { requiresAdmin: true });

  await step('12', 'pilot readiness overview', async () => {
    const r = await callCallable(
      'getPilotReadinessOverview',
      { environment: 'sandbox', testRunId: TEST_RUN },
      adminToken,
    );
    assert(r.city === 'İzmir', 'wrong city');
    assert(Array.isArray(r.checks), 'missing checks');
    return { overall: r.overall, checks: r.checks.length };
  }, { requiresAdmin: true });

  await step('13', 'pilot evaluate immutable record', async () => {
    const r = await callCallable(
      'evaluatePilotReadiness',
      { environment: 'sandbox', testRunId: TEST_RUN },
      adminToken,
    );
    assert(r.checkRecordId, 'missing check record');
    assert(r.autoActivation === false, 'auto activation leaked');
    return { checkRecordId: r.checkRecordId };
  }, { requiresAdmin: true });

  await step('14', 'pilot launch approval', async () => {
    const r = await callCallable(
      'approvePilotLaunch',
      {
        reason: 'Phase 18 isolated sandbox pilot approval test',
        environment: 'sandbox',
        testRunId: TEST_RUN,
        rollbackPlan: 'Manual rollback',
      },
      adminToken,
    );
    assert(r.ok === true, 'approval failed');
    assert(r.marketAutoActivated === false, 'market auto activated');
    return { decisionId: r.decisionId };
  }, { requiresAdmin: true });

  await step('15', 'pilot monitoring overview', async () => {
    const r = await callCallable(
      'getPilotMonitoringOverview',
      { environment: 'sandbox', testRunId: TEST_RUN },
      adminToken,
    );
    assert(r.summary, 'missing summary');
    return r.summary;
  }, { requiresAdmin: true });

  const summary = {
    generatedAt: new Date().toISOString(),
    testRunId: TEST_RUN,
    pass: results.filter((r) => r.pass).length,
    fail: results.filter((r) => !r.pass && !r.skipped).length,
    skipped: results.filter((r) => r.skipped).length,
    results,
    iyzicoCalled: false,
    productionBusinessDataAffected: false,
    adminTokenAvailable: Boolean(adminToken),
  };
  fs.writeFileSync(path.join(OUT, 'live-phase18-exit-gate.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ pass: summary.pass, fail: summary.fail, skipped: summary.skipped }));
  if (summary.fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
