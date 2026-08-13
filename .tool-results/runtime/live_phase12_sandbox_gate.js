/**
 * Phase 12 sandbox marketplace E2E gate (Super Test only).
 * Writes evidence to .tool-results/phase12-live/live-phase12-sandbox-gate.json
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const PROJECT = 'cleanza-d4662';
const PROJECT_NUMBER = '257449390490';
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const REGION = 'us-central1';
const EMAIL = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const PROVIDER_UID = process.env.CLEANZA_PROVIDER_UID || 'VjOazWgiUbXWSvNXZRiLdr8gZIG2';
const OUT = path.resolve(__dirname, '../phase12-live/live-phase12-sandbox-gate.json');
const DEBUG_PORTS = (process.env.CLEANZA_CHROME_DEBUG_PORT || '58464,64579').split(',');

function readApiKey() {
  return fs
    .readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8')
    .match(/apiKey:\s*'([^']+)'/)[1];
}

function maskId(value) {
  const s = String(value || '');
  if (s.length <= 8) return '***';
  return `${s.slice(0, 4)}…${s.slice(-4)}`;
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
          resolve({ status: res.statusCode, body: parsed });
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
      .get({ hostname: u.hostname, path: u.pathname + u.search, headers }, (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(raw) });
          } catch (_) {
            resolve({ status: res.statusCode, body: raw });
          }
        });
      })
      .on('error', reject);
  });
}

function patchJson(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify(body);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'PATCH',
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
          if (res.statusCode >= 400) reject(new Error(raw.slice(0, 600)));
          else resolve(raw);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function field(fields, key) {
  const f = fields && fields[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  if (f.integerValue != null) return Number(f.integerValue);
  if (f.doubleValue != null) return Number(f.doubleValue);
  if (f.mapValue != null) {
    const out = {};
    for (const [k, v] of Object.entries(f.mapValue.fields || {})) {
      out[k] = field({ [k]: v }, k);
    }
    return out;
  }
  return null;
}

function unwrap(body) {
  return body && body.result != null ? body.result : body;
}

let appCheckToken = null;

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

async function setupAppCheck(page) {
  if (page) {
    const fromChrome = await page.evaluate(() => localStorage.getItem('cleanza_app_check_debug_token'));
    if (fromChrome) {
      const exchangeRes = await postJson(
        `https://firebaseappcheck.googleapis.com/v1/projects/${PROJECT_NUMBER}/apps/${WEB_APP_ID}:exchangeDebugToken?key=${readApiKey()}`,
        { debug_token: fromChrome },
      );
      if (exchangeRes.body?.token) {
        appCheckToken = exchangeRes.body.token;
        return { source: 'chrome_debug_token' };
      }
    }
  }
  const bearer = await firebaseCliAccessToken();
  const debugToken = crypto.randomUUID();
  const parent = `projects/${PROJECT_NUMBER}/apps/${WEB_APP_ID}`;
  await postJson(
    `https://firebaseappcheck.googleapis.com/v1/${parent}/debugTokens`,
    { displayName: `phase12-gate-${new Date().toISOString().slice(0, 10)}`, token: debugToken },
    { Authorization: `Bearer ${bearer}` },
  ).catch(() => {});
  const exchangeRes = await postJson(
    `https://firebaseappcheck.googleapis.com/v1/projects/${PROJECT_NUMBER}/apps/${WEB_APP_ID}:exchangeDebugToken?key=${readApiKey()}`,
    { debug_token: debugToken },
  );
  if (exchangeRes.status >= 400 || !exchangeRes.body?.token) {
    throw new Error(`appCheckExchange:${exchangeRes.status}`);
  }
  appCheckToken = exchangeRes.body.token;
  return { source: 'registered_debug_token' };
}

async function readFinanceMeta(uid, token) {
  const res = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/providerFinancePrivate/${uid}`,
    { Authorization: `Bearer ${token}` },
  );
  if (res.status !== 200) return { exists: false };
  const fields = res.body?.fields || {};
  const keyLen = fields.subMerchantKey?.stringValue?.length || 0;
  return {
    exists: true,
    hasSubMerchantKey: keyLen > 0,
    environment: fields.environment?.stringValue || null,
    status: fields.status?.stringValue || null,
  };
}

function encodeValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (typeof value === 'string') return { stringValue: value };
  return { stringValue: String(value) };
}

async function ensureSandboxMarketLocation(token, testRunId) {
  const eligibility = await postJson(
    `https://${REGION}-${PROJECT}.cloudfunctions.net/getMarketEligibility`,
    {
      data: {
        city: 'İzmir',
        district: 'Konak',
        action: 'checkout_init',
        environment: 'sandbox',
        testRunId,
      },
    },
    {},
  );
  const allowed = unwrap(eligibility.body)?.allowed === true;
  if (allowed) return { configured: true, preExisting: true };
  const docId = 'district_izmir_konak';
  const payload = {
    scopeType: 'district',
    country: 'Türkiye',
    city: 'İzmir',
    district: 'Konak',
    marketState: 'customer_pilot',
    consumerOnboarding: true,
    corporateOnboarding: true,
    providerOnboarding: true,
    normalJobs: true,
    emergencyJobs: true,
    environment: 'sandbox',
    isTestData: true,
    testRunId,
    lastChangeReason: 'phase12 sandbox gate fixture',
  };
  const mask = Object.keys(payload).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/market_locations/${docId}?${mask}`,
    { fields: Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, encodeValue(v)])) },
    { Authorization: `Bearer ${token}` },
  );
  return { configured: true, preExisting: false };
}

async function auth() {
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  return { uid: signIn.body.localId, token: signIn.body.idToken, email: EMAIL };
}

async function call(session, name, data) {
  const headers = { Authorization: `Bearer ${session.token}` };
  if (appCheckToken) headers['X-Firebase-AppCheck'] = appCheckToken;
  const res = await postJson(
    `https://${REGION}-${PROJECT}.cloudfunctions.net/${name}`,
    { data },
    headers,
  );
  if (res.status >= 400) {
    const err = res.body?.error || res.body;
    throw new Error(`${name}:${res.status}:${JSON.stringify(err).slice(0, 400)}`);
  }
  return unwrap(res.body);
}

async function readDoc(session, collection, id, tokenOverride) {
  const res = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${collection}/${id}`,
    { Authorization: `Bearer ${tokenOverride || session.token}` },
  );
  return res.body?.fields || {};
}

async function patchPersona(session, persona) {
  const mask = 'updateMask.fieldPaths=activeTestPersona&updateMask.fieldPaths=updatedAt';
  try {
    await patchJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}?${mask}`,
      {
        fields: {
          activeTestPersona: { stringValue: persona },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      },
      { Authorization: `Bearer ${session.token}` },
    );
  } catch (_) {}
}

async function acceptLegalBatch(session, testRunId, jobId, offerId, ctx, extraPlaceholders = {}) {
  for (const documentType of ctx.docs) {
    const gen = await call(session, 'generateLegalDocumentInstance', {
      documentType,
      isTestData: true,
      testRunId,
      transactionType: ctx.transactionType,
      protectedActionKey: ctx.actionKey,
      workspace: 'customer',
      actorKey: 'supertest:customer',
      projectId: jobId,
      parentJobId: jobId,
      offerId,
      scope: { jobId, projectId: jobId, offerId, providerId: PROVIDER_UID },
      requiredPartyUserIds: [session.uid],
      partyRoleByUserId: { [session.uid]: 'customer' },
      placeholderData: {
        'customer.fullName': 'Süper Test Müşteri',
        'provider.fullName': 'Süper Test Usta',
        'user.fullName': 'Süper Test Müşteri',
        'project.projectId': jobId,
        'workPackage.title': 'Phase 12 Sandbox',
        'offer.customerTotal': '750',
        contractDate: new Date().toISOString().slice(0, 10),
        ...extraPlaceholders,
      },
    });
    if (gen.alreadyAccepted) continue;
    await call(session, 'acceptLegalDocument', {
      documentInstanceId: gen.documentInstanceId,
      documentHash: gen.documentHash,
      action: 'accept',
    });
  }
}

async function connectPage() {
  for (const port of DEBUG_PORTS) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port.trim()}`, { timeout: 15000 });
      const page = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p.url().includes('localhost:5000'));
      if (page) return { browser, page };
      await browser.close().catch(() => {});
    } catch (_) {}
  }
  throw new Error('localhost:5000 tab missing');
}

async function completeIyzicoSandbox(payPage, mode = 'success') {
  await payPage.waitForLoadState('networkidle', { timeout: 90000 }).catch(() => {});
  await payPage.waitForTimeout(2000);
  const cardNumber = mode === 'decline' ? '4111111111111129' : '5528790000000008';
  await payPage.locator('#ccname').fill('Cleanza Test', { timeout: 15000 });
  await payPage.locator('#ccnumber').fill(cardNumber, { timeout: 15000 });
  await payPage.locator('#ccexp').fill('12/30', { timeout: 15000 });
  await payPage.locator('#cccvc').fill('123', { timeout: 15000 });
  await payPage.locator('#iyz-payment-button').click({ timeout: 30000 });
  await payPage.waitForTimeout(8000);
  const pages = payPage.context().pages();
  const active = pages.find((p) => /iyzipay|3dsecure|3ds/i.test(p.url())) || payPage;
  const confirm = active.locator('button, input[type="submit"], a').filter({ hasText: /Onayla|Confirm|Submit|Başarılı|Success|Devam/i }).first();
  if (await confirm.count()) {
    await confirm.click({ timeout: 20000 }).catch(() => {});
  }
  await payPage.waitForTimeout(mode === 'decline' ? 12000 : 20000);
  return { submitted: true, mode };
}

async function invokeCallbackReplay(adminToken, paymentIntentId) {
  const priv = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/paymentPrivate/${paymentIntentId}`,
    { Authorization: `Bearer ${adminToken}` },
  );
  const token = priv.body?.fields?.iyzicoToken?.stringValue;
  if (!token) return { ok: false, reason: 'callback_token_missing' };
  const callbackUrl = `https://iyzicopaymentcallback-3xpa4fwnka-uc.a.run.app`;
  const first = await postJson(callbackUrl, { token });
  const second = await postJson(callbackUrl, { token });
  const auditRes = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    {
      structuredQuery: {
        from: [{ collectionId: 'paymentAuditEvents' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'paymentIntentId' },
            op: 'EQUAL',
            value: { stringValue: paymentIntentId },
          },
        },
        limit: 20,
      },
    },
    { Authorization: `Bearer ${adminToken}` },
  );
  const replayAudit = (Array.isArray(auditRes.body) ? auditRes.body : []).some(
    (r) => r.document?.fields?.eventType?.stringValue === 'callback_replay_ignored',
  );
  return {
    ok: first.status === 200 && second.status === 200 && replayAudit,
    firstStatus: first.status,
    secondStatus: second.status,
    replayAudit,
  };
}

function photo(group) {
  return [
    {
      url: `https://firebasestorage.googleapis.com/v0/b/cleanza-d4662.appspot.com/o/supertest%2F${group}.jpg?alt=media`,
      storagePath: `supertest/${group}.jpg`,
      fileName: `${group}.jpg`,
      contentType: 'image/jpeg',
      sizeBytes: 1024,
      type: 'image',
      mediaType: 'photo',
      groupId: group,
    },
  ];
}

async function main() {
  const report = {
    startedAt: new Date().toISOString(),
    steps: [],
    pass: false,
    stopReason: null,
  };
  const note = (s) => report.steps.push({ at: new Date().toISOString(), step: s });

  try {
    note('app_check');
    let chromePage = null;
    try {
      const connected = await connectPage();
      chromePage = connected.page;
    } catch (_) {}
    report.appCheck = await setupAppCheck(chromePage);

    note('auth');
    const session = await auth();
    const userFields = await readDoc(session, 'users', session.uid);
    const testRunId = field(userFields, 'activeSuperTestRunId');
    if (!testRunId) throw new Error('activeSuperTestRunId missing');

    note('submerchant_meta');
    const adminToken = await firebaseCliAccessToken();
    const financeMeta = await readFinanceMeta(PROVIDER_UID, adminToken);
    report.submerchant = {
      verdict: financeMeta.hasSubMerchantKey ? 'SANDBOX_SUBMERCHANT_READY' : 'MISSING_SUBMERCHANT',
      hasSubMerchantKey: financeMeta.hasSubMerchantKey === true,
      environment: financeMeta.environment || 'sandbox',
      status: financeMeta.status,
    };
    if (!report.submerchant.hasSubMerchantKey) {
      throw new Error('STOP: provider subMerchantKey missing');
    }

    note('market_location');
    report.marketLocation = await ensureSandboxMarketLocation(adminToken, testRunId);
    const marketCheck = await postJson(
      `https://${REGION}-${PROJECT}.cloudfunctions.net/getMarketEligibility`,
      {
        data: {
          city: 'İzmir',
          district: 'Konak',
          action: 'checkout_init',
          environment: 'sandbox',
          testRunId,
        },
      },
      {},
    );
    report.marketLocation.checkoutAllowed = unwrap(marketCheck.body)?.allowed === true;
    if (!report.marketLocation.checkoutAllowed) {
      throw new Error('STOP: market location checkout gate denied Konak');
    }

    note('create_job');
    const created = await call(session, 'createCustomerJobRequest', {
      categoryId: 'electric',
      categoryName: 'Elektrik',
      serviceName: 'Elektrik Tesisat',
      title: 'Phase 12 iyzico Sandbox Gate',
      description: 'Isolated super test marketplace payment gate fixture',
      city: 'İzmir',
      district: 'Konak',
      neighborhood: 'Alsancak',
      addressLine: 'Phase12 Test Cad. No:12',
      fullAddress: 'Phase12 Test Cad. No:12, Alsancak, Konak, İzmir',
      customerFullName: 'Süper Test Müşteri',
      customerPhone: '+905551112233',
      identityNumber: '11111111110',
      isTestData: true,
      testRunId,
      requiresDiscovery: false,
      phoneVerified: true,
      media: photo('general_area'),
    });
    const jobId = created.jobId;
    if (!jobId) throw new Error('job create failed');

    note('create_offer');
    const offerRes = await postJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/offers`,
      {
        fields: {
          jobId: { stringValue: jobId },
          providerId: { stringValue: PROVIDER_UID },
          price: { doubleValue: 750 },
          status: { stringValue: 'pending' },
          isTestData: { booleanValue: true },
          testRunId: { stringValue: testRunId },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      },
      { Authorization: `Bearer ${session.token}` },
    );
    const offerId = offerRes.body?.name?.split('/').pop();
    if (!offerId) throw new Error('offer create failed');

    await patchPersona(session, 'customer');
    note('legal_offer_accept');
    await acceptLegalBatch(session, testRunId, jobId, offerId, {
      docs: ['customer_framework_agreement', 'accepted_offer_record'],
      transactionType: 'customer_offer_accept',
      actionKey: 'customer_offer_accept',
    });

    note('accept_offer');
    await call(session, 'acceptOfferForJob', { jobId, offerId, providerId: PROVIDER_UID });

    note('legal_payment_initiate');
    await acceptLegalBatch(session, testRunId, jobId, offerId, {
      docs: ['customer_framework_agreement', 'payment_terms', 'direct_service_agreement'],
      transactionType: 'customer_payment_initiate',
      actionKey: 'customer_payment_initiate',
    });

    note('patch_customer_checkout_profile');
    const profileMask = [
      'fullName',
      'identityNumber',
      'phoneNumber',
      'email',
      'verifiedAddress',
      'city',
      'updatedAt',
    ]
      .map((k) => `updateMask.fieldPaths=${k}`)
      .join('&');
    await patchJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}?${profileMask}`,
      {
        fields: {
          fullName: { stringValue: 'Süper Test Müşteri' },
          identityNumber: { stringValue: '11111111110' },
          phoneNumber: { stringValue: '+905551112233' },
          email: { stringValue: EMAIL },
          verifiedAddress: { stringValue: 'Phase12 Test Cad. No:12, Alsancak, Konak, İzmir' },
          city: { stringValue: 'İzmir' },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      },
      { Authorization: `Bearer ${session.token}` },
    );

    const paymentIntentId = `iyz_${jobId}_${offerId}`;
    report.fixture = {
      jobId: maskId(jobId),
      offerId: maskId(offerId),
      testRunId: maskId(testRunId),
      paymentIntentId: maskId(paymentIntentId),
      providerUid: maskId(PROVIDER_UID),
    };

    note('checkout_callable');
    const checkout = await call(session, 'createIyzicoCheckoutSession', { jobId, offerId });
    if (!checkout.paymentPageUrl) throw new Error('checkout missing paymentPageUrl');
    report.checkout = {
      paymentIntentId: maskId(checkout.paymentIntentId || paymentIntentId),
      state: checkout.state || 'awaiting_customer_payment',
      idempotent: checkout.idempotent === true,
    };
    const checkoutDup = await call(session, 'createIyzicoCheckoutSession', { jobId, offerId });
    report.duplicateChargePrevention = {
      sameIntent:
        (checkoutDup.paymentIntentId || paymentIntentId) === (checkout.paymentIntentId || paymentIntentId),
      idempotent: checkoutDup.idempotent === true,
    };

    note('ui_sandbox_payment');
    const { browser, page } = await connectPage();
    const payPage = await browser.newPage();
    await payPage.goto(checkout.paymentPageUrl, { waitUntil: 'domcontentloaded', timeout: 120000 });
    report.checkoutAutomation = await completeIyzicoSandbox(payPage);
    await payPage.close().catch(() => {});
    await page.waitForTimeout(5000);

    note('poll_payment_status');
    let paid = false;
    for (let i = 0; i < 12; i += 1) {
      const status = await call(session, 'retrieveIyzicoPaymentStatus', { paymentIntentId });
      if (status.state === 'paid_held') {
        paid = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 5000));
    }
    if (!paid) throw new Error('STOP: payment did not reach paid_held');

    note('verify_payment_job_linkage');
    const jobFields = await readDoc(session, 'jobs', jobId, adminToken);
    const payFields = await readDoc(session, 'payments', paymentIntentId, adminToken);
    const statusCallable = await call(session, 'retrieveIyzicoPaymentStatus', { paymentIntentId });
    report.linkage = {
      jobPaymentProvider: field(jobFields, 'paymentProvider'),
      jobPaymentIntentId: maskId(field(jobFields, 'paymentIntentId')),
      jobPaymentState: field(jobFields, 'paymentState'),
      jobOfferId: maskId(field(jobFields, 'acceptedOfferId')),
      jobProviderId: maskId(field(jobFields, 'acceptedProviderId')),
      paymentJobId: maskId(field(payFields, 'jobId')),
      paymentOfferId: maskId(field(payFields, 'offerId')),
      paymentProviderId: maskId(field(payFields, 'providerId')),
      paymentState: field(payFields, 'state'),
      callableState: statusCallable.state,
    };
    if (
      field(jobFields, 'paymentProvider') !== 'iyzico' ||
      field(jobFields, 'paymentIntentId') !== paymentIntentId ||
      field(jobFields, 'paymentState') !== 'paid_held' ||
      field(payFields, 'jobId') !== jobId ||
      field(payFields, 'offerId') !== offerId ||
      field(payFields, 'providerId') !== PROVIDER_UID ||
      (field(payFields, 'state') !== 'paid_held' && statusCallable.state !== 'paid_held')
    ) {
      throw new Error('STOP: payment/job linkage mismatch');
    }

    note('status_retrieve_idempotent');
    const status1 = await call(session, 'retrieveIyzicoPaymentStatus', { paymentIntentId });
    const status2 = await call(session, 'retrieveIyzicoPaymentStatus', { paymentIntentId });
    report.statusPoll = { state1: status1.state, state2: status2.state, idempotent: status1.state === status2.state };

    note('callback_replay');
    report.callbackReplay = await invokeCallbackReplay(adminToken, paymentIntentId);
    if (!report.callbackReplay.ok) {
      throw new Error('STOP: callback replay verification failed');
    }

    note('early_release_blocked');
    try {
      await call(session, 'approveIyzicoProviderRelease', { paymentIntentId, jobId });
      report.earlyReleaseBlocked = false;
    } catch (e) {
      report.earlyReleaseBlocked = true;
      report.earlyReleaseError = String(e.message).slice(0, 200);
    }

    note('provider_workflow_to_otp');
    await patchPersona(session, 'provider');
    report.workflowSteps = [];
    for (const step of ['on_the_way', 'arrived', 'started']) {
      const r = await call(session, 'advanceProviderWorkflow', {
        jobId,
        step,
        lat: 38.43,
        lng: 27.14,
      });
      report.workflowSteps.push({ step, status: r.status, ok: true });
    }
    for (const stage of ['before', 'after']) {
      await call(session, 'recordJobEvidenceStage', {
        jobId,
        evidenceStage: stage,
        mediaUrl: `supertest://phase12/${jobId}/${stage}`,
      });
      report.workflowSteps.push({ evidenceStage: stage, ok: true });
    }
    const completed = await call(session, 'advanceProviderWorkflow', { jobId, step: 'completed' });
    report.workflowSteps.push({ step: 'completed', status: completed.status, ok: true });

    await patchPersona(session, 'customer');
    await call(session, 'approveJobQualityReview', { jobId });

    note('otp_closure');
    await acceptLegalBatch(session, testRunId, jobId, offerId, {
      docs: ['otp_acceptance_record', 'final_delivery_record'],
      transactionType: 'customer_final_delivery',
      actionKey: 'customer_final_delivery',
    }, {
      'otp.transactionId': `otp_${jobId}`,
      otpTransactionId: `otp_${jobId}`,
    });
    await patchPersona(session, 'provider');
    await call(session, 'confirmJobOtp', { jobId, otp: '123456' });

    note('provider_release_callable');
    await patchPersona(session, 'provider');
    const release1 = await call(session, 'approveIyzicoProviderRelease', {
      paymentIntentId,
      jobId,
    });
    report.release = {
      first: { ok: release1?.ok === true, state: release1?.state, idempotent: release1?.idempotent },
    };
    const payFieldsAfter = await readDoc(session, 'payments', paymentIntentId, adminToken);
    report.release.paymentState = field(payFieldsAfter, 'state');
    report.release.jobPaymentState = field((await readDoc(session, 'jobs', jobId)), 'paymentState');

    note('duplicate_release_idempotent');
    const release2 = await call(session, 'approveIyzicoProviderRelease', {
      paymentIntentId,
      jobId,
    });
    report.release.second = {
      ok: release2?.ok === true,
      state: release2?.state,
      idempotent: release2?.idempotent === true,
    };

    note('failed_payment_fixture');
    const failedCreated = await call(session, 'createCustomerJobRequest', {
      categoryId: 'electric',
      categoryName: 'Elektrik',
      serviceName: 'Elektrik Tesisat',
      title: 'Phase 12 iyzico Sandbox Fail Gate',
      description: 'Isolated failed payment fixture',
      city: 'İzmir',
      district: 'Konak',
      neighborhood: 'Alsancak',
      addressLine: 'Phase12 Fail Cad. No:13',
      fullAddress: 'Phase12 Fail Cad. No:13, Alsancak, Konak, İzmir',
      customerFullName: 'Süper Test Müşteri',
      customerPhone: '+905551112233',
      identityNumber: '11111111110',
      isTestData: true,
      testRunId,
      requiresDiscovery: false,
      phoneVerified: true,
      media: photo('general_area'),
    });
    const failJobId = failedCreated.jobId;
    const failOfferRes = await postJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/offers`,
      {
        fields: {
          jobId: { stringValue: failJobId },
          providerId: { stringValue: PROVIDER_UID },
          price: { doubleValue: 750 },
          status: { stringValue: 'pending' },
          isTestData: { booleanValue: true },
          testRunId: { stringValue: testRunId },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      },
      { Authorization: `Bearer ${session.token}` },
    );
    const failOfferId = failOfferRes.body?.name?.split('/').pop();
    await patchPersona(session, 'customer');
    await acceptLegalBatch(session, testRunId, failJobId, failOfferId, {
      docs: ['customer_framework_agreement', 'accepted_offer_record'],
      transactionType: 'customer_offer_accept',
      actionKey: 'customer_offer_accept',
    });
    await call(session, 'acceptOfferForJob', { jobId: failJobId, offerId: failOfferId, providerId: PROVIDER_UID });
    await acceptLegalBatch(session, testRunId, failJobId, failOfferId, {
      docs: ['customer_framework_agreement', 'payment_terms', 'direct_service_agreement'],
      transactionType: 'customer_payment_initiate',
      actionKey: 'customer_payment_initiate',
    });
    const failPaymentIntentId = `iyz_${failJobId}_${failOfferId}`;
    const failCheckout = await call(session, 'createIyzicoCheckoutSession', { jobId: failJobId, offerId: failOfferId });
    const failPayPage = await browser.newPage();
    await failPayPage.goto(failCheckout.paymentPageUrl, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await completeIyzicoSandbox(failPayPage, 'decline');
    await failPayPage.close().catch(() => {});
    let failState = 'awaiting_customer_payment';
    for (let i = 0; i < 8; i += 1) {
      const st = await call(session, 'retrieveIyzicoPaymentStatus', { paymentIntentId: failPaymentIntentId });
      failState = st.state;
      if (failState === 'failed' || failState === 'payment_failed') break;
      await new Promise((r) => setTimeout(r, 4000));
    }
    report.failedPayment = { state: failState, blockedPaidHeld: failState !== 'paid_held' };

    note('cancel_fixture');
    const cancelCreated = await call(session, 'createCustomerJobRequest', {
      categoryId: 'electric',
      categoryName: 'Elektrik',
      serviceName: 'Elektrik Tesisat',
      title: 'Phase 12 iyzico Sandbox Cancel Gate',
      description: 'Isolated cancel fixture',
      city: 'İzmir',
      district: 'Konak',
      neighborhood: 'Alsancak',
      addressLine: 'Phase12 Cancel Cad. No:14',
      fullAddress: 'Phase12 Cancel Cad. No:14, Alsancak, Konak, İzmir',
      customerFullName: 'Süper Test Müşteri',
      customerPhone: '+905551112233',
      identityNumber: '11111111110',
      isTestData: true,
      testRunId,
      requiresDiscovery: false,
      phoneVerified: true,
      media: photo('general_area'),
    });
    const cancelJobId = cancelCreated.jobId;
    const cancelOfferRes = await postJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/offers`,
      {
        fields: {
          jobId: { stringValue: cancelJobId },
          providerId: { stringValue: PROVIDER_UID },
          price: { doubleValue: 750 },
          status: { stringValue: 'pending' },
          isTestData: { booleanValue: true },
          testRunId: { stringValue: testRunId },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      },
      { Authorization: `Bearer ${session.token}` },
    );
    const cancelOfferId = cancelOfferRes.body?.name?.split('/').pop();
    await acceptLegalBatch(session, testRunId, cancelJobId, cancelOfferId, {
      docs: ['customer_framework_agreement', 'accepted_offer_record'],
      transactionType: 'customer_offer_accept',
      actionKey: 'customer_offer_accept',
    });
    await call(session, 'acceptOfferForJob', { jobId: cancelJobId, offerId: cancelOfferId, providerId: PROVIDER_UID });
    await acceptLegalBatch(session, testRunId, cancelJobId, cancelOfferId, {
      docs: ['customer_framework_agreement', 'payment_terms', 'direct_service_agreement'],
      transactionType: 'customer_payment_initiate',
      actionKey: 'customer_payment_initiate',
    });
    const cancelPaymentIntentId = `iyz_${cancelJobId}_${cancelOfferId}`;
    const cancelCheckout = await call(session, 'createIyzicoCheckoutSession', { jobId: cancelJobId, offerId: cancelOfferId });
    const cancelPayPage = await browser.newPage();
    await cancelPayPage.goto(cancelCheckout.paymentPageUrl, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await completeIyzicoSandbox(cancelPayPage, 'success');
    await cancelPayPage.close().catch(() => {});
    let cancelPaid = false;
    for (let i = 0; i < 10; i += 1) {
      const st = await call(session, 'retrieveIyzicoPaymentStatus', { paymentIntentId: cancelPaymentIntentId });
      if (st.state === 'paid_held') {
        cancelPaid = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 4000));
    }
    await patchPersona(session, 'customer');
    const cancelRes = cancelPaid
      ? await call(session, 'reverseIyzicoPayment', { paymentIntentId: cancelPaymentIntentId, operation: 'cancel' })
      : { ok: false, state: 'not_paid' };
    const cancelPayFields = await readDoc(session, 'payments', cancelPaymentIntentId, adminToken);
    report.refundCancel = {
      cancelPaid,
      cancelState: cancelRes.state,
      finalPaymentState: field(cancelPayFields, 'state'),
    };

    report.pass =
      (report.linkage.paymentState === 'paid_held' || report.linkage.callableState === 'paid_held') &&
      report.release.paymentState === 'provider_release_approved' &&
      report.earlyReleaseBlocked === true &&
      report.release.second.idempotent === true &&
      report.callbackReplay?.ok === true &&
      report.failedPayment?.blockedPaidHeld === true &&
      report.refundCancel?.finalPaymentState === 'cancelled' &&
      report.duplicateChargePrevention?.sameIntent === true;
    if (!report.pass) report.stopReason = 'gate assertions incomplete';
  } catch (e) {
    report.stopReason = String(e.message || e).slice(0, 500);
    report.pass = false;
  }

  report.completedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(report.pass ? 'PHASE12_SANDBOX_GATE_PASS' : 'PHASE12_SANDBOX_GATE_FAIL');
  console.log(JSON.stringify({ pass: report.pass, stopReason: report.stopReason, fixture: report.fixture }, null, 2));
  process.exit(report.pass ? 0 : 1);
}

main();
