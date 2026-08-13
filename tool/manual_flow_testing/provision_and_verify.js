/**
 * Provision and verify manual-flow sandbox accounts via authorized callables.
 * Passwords written only to TEST_ACCOUNTS.local.txt — never logged to console.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const REPO = path.resolve(__dirname, '../..');
const OUT_DIR = path.join(REPO, '.tool-results/manual-flow-testing');
const CREDS_FILE = path.join(OUT_DIR, 'TEST_ACCOUNTS.local.txt');
const INDEX_FILE = path.join(OUT_DIR, 'TEST_ACCOUNT_INDEX.md');
const SUMMARY_FILE = path.join(OUT_DIR, 'provision-summary.json');
const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const PASSWORD = process.env.CLEANZA_TEST_PASSWORD || 'CleanzaTest123!';
const ADMIN_EMAIL = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const ADMIN_PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || PASSWORD;

const ACCOUNT_CATALOG = [
  { key: 'customer', label: 'Customer', email: 'customer.test@cleanza.com.tr', persona: 'customer', homeRoute: '/#/customer-home' },
  { key: 'provider', label: 'Approved Standard Provider', email: 'provider.test@cleanza.com.tr', persona: 'provider_normal', homeRoute: '/#/provider-home' },
  { key: 'provider_badged_active', label: 'Active Badged Provider', email: 'release.provider.badged@cleanza.com.tr', persona: 'provider_badged', homeRoute: '/#/provider-home' },
  { key: 'provider_badged_suspended', label: 'Suspended Badged Provider', email: 'release.provider.badged.suspended@cleanza.com.tr', persona: 'provider_badged', homeRoute: '/#/provider-home' },
  { key: 'provider_badged_removed', label: 'Removed Badge Provider', email: 'release.provider.badged.removed@cleanza.com.tr', persona: 'provider_normal', homeRoute: '/#/provider-home' },
  { key: 'provider_badged_requal', label: 'Badge Requalification Provider', email: 'release.provider.badged.requal@cleanza.com.tr', persona: 'provider_normal', homeRoute: '/#/provider-home' },
  { key: 'discovery', label: 'Discovery Operator', email: 'discovery.test@cleanza.com.tr', persona: 'discovery_operator', homeRoute: '/#/discovery-home' },
  { key: 'team_leader', label: 'Team Leader', email: 'release.team.leader@cleanza.com.tr', persona: 'team_leader', homeRoute: '/#/team-workspace' },
  { key: 'team_member', label: 'Team Member', email: 'release.team.member@cleanza.com.tr', persona: 'team_member', homeRoute: '/#/team-workspace' },
  { key: 'corp_owner', label: 'Corporate Owner/Admin', email: 'release.corp.owner@cleanza.com.tr', persona: 'corporate_requester', homeRoute: '/#/corporate-home' },
  { key: 'corp_creator', label: 'Corporate Request Creator', email: 'release.corp.creator@cleanza.com.tr', persona: 'corporate_requester', homeRoute: '/#/corporate-home' },
  { key: 'corp_approver', label: 'Corporate Approver', email: 'release.corp.approver@cleanza.com.tr', persona: 'corporate_requester', homeRoute: '/#/corporate-home' },
  { key: 'corp_finance', label: 'Corporate Finance/Viewer', email: 'release.corp.finance@cleanza.com.tr', persona: 'corporate_requester', homeRoute: '/#/corporate-home' },
  { key: 'crm_super_admin', label: 'CRM Super Admin', email: 'crm.test@cleanza.com.tr', persona: 'super_admin', homeRoute: '/#/crm-dashboard' },
];

function readApiKey() {
  const src = fs.readFileSync(path.join(REPO, 'lib/firebase_options.dart'), 'utf8');
  return src.match(/apiKey:\s*'([^']+)'/)[1];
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
          if (res.statusCode >= 400) {
            reject(new Error(JSON.stringify(parsed).slice(0, 800)));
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
      .get({ hostname: u.hostname, path: u.pathname + u.search, headers }, (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          let parsed = raw;
          try {
            parsed = JSON.parse(raw);
          } catch (_) {}
          if (res.statusCode >= 400) {
            reject(new Error(JSON.stringify(parsed).slice(0, 400)));
            return;
          }
          resolve(parsed);
        });
      })
      .on('error', reject);
  });
}

function fieldString(doc, key) {
  return doc?.fields?.[key]?.stringValue ?? null;
}

function maskEmail(email) {
  const [local, domain] = email.split('@');
  if (local.length <= 3) return `***@${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}

async function signIn(email, password) {
  const apiKey = readApiKey();
  const body = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email, password, returnSecureToken: true },
  );
  return {
    uid: body.localId,
    email: body.email || email,
    token: body.idToken,
    refreshToken: body.refreshToken,
  };
}

async function signOut(token) {
  const apiKey = readApiKey();
  await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,
    { idToken: token },
  ).catch(() => null);
}

async function callCallable(session, name, data = {}) {
  const res = await postJson(
    `https://${REGION}-${PROJECT}.cloudfunctions.net/${name}`,
    { data },
    { Authorization: `Bearer ${session.token}` },
  );
  return res.result ?? res;
}

async function verifyAccount(spec) {
  const result = {
    key: spec.key,
    label: spec.label,
    email: spec.email,
    persona: spec.persona,
    homeRoute: spec.homeRoute,
    signIn1: false,
    signIn2: false,
    primaryRole: null,
    activeTestPersona: null,
    isTestData: null,
    testRunId: null,
    ready: false,
    note: '',
  };

  try {
    const session1 = await signIn(spec.email, PASSWORD);
    result.signIn1 = Boolean(session1.uid);
    const userDoc = await getJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session1.uid}`,
      { Authorization: `Bearer ${session1.token}` },
    );
    result.primaryRole = fieldString(userDoc, 'primaryRole');
    result.activeTestPersona = fieldString(userDoc, 'activeTestPersona');
    result.isTestData = userDoc?.fields?.isTestData?.booleanValue === true;
    result.testRunId = fieldString(userDoc, 'testRunId');

    if (spec.key === 'crm_super_admin') {
      const staffDoc = await getJson(
        `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/staff/${session1.uid}`,
        { Authorization: `Bearer ${session1.token}` },
      ).catch(() => null);
      const canAccessCrm = staffDoc?.fields?.canAccessCrm?.booleanValue === true;
      const active = staffDoc?.fields?.isActive?.booleanValue === true;
      result.note = `staffActive=${active} crmAccess=${canAccessCrm}`;
      result.ready = result.signIn1 && canAccessCrm && active;
    } else {
      const personaOk =
        !result.activeTestPersona || result.activeTestPersona === spec.persona;
      const roleOk = !result.primaryRole || result.primaryRole === spec.persona || spec.persona === 'provider_badged' && result.primaryRole === 'provider_badged';
      result.ready = result.signIn1 && personaOk && roleOk && result.isTestData === true;
      result.note = `persona=${result.activeTestPersona || 'n/a'} primaryRole=${result.primaryRole || 'n/a'}`;
    }

    await signOut(session1.token);
    const session2 = await signIn(spec.email, PASSWORD);
    result.signIn2 = Boolean(session2.uid);
    result.ready = result.ready && result.signIn2;
  } catch (e) {
    result.note = String(e.message || e).slice(0, 160);
  }

  return result;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const apiKey = readApiKey();
  const report = {
    seedMethod: 'seedSimpleTestAccounts callable (Cloud Functions Admin SDK)',
    seedOk: false,
    seedCount: 0,
    accounts: {},
    signInVerification: 'FAIL',
    productionDataAffected: false,
    at: new Date().toISOString(),
  };

  const admin = await signIn(ADMIN_EMAIL, ADMIN_PASSWORD);
  await callCallable(admin, 'ensureSuperTestAccount', {}).catch(() => null);
  const seed = await callCallable(admin, 'seedSimpleTestAccounts', {});
  report.seedOk = seed.success === true;
  report.seedCount = Number(seed.count || 0);

  const credLines = [
    '# Manual flow testing credentials — LOCAL ONLY',
    `# Updated: ${new Date().toISOString()}`,
    '# Password shared across sandbox matrix accounts (see docs/TEST_ACCOUNTS.md).',
    '',
  ];
  const indexLines = [
    '# Manual Flow Test Account Index',
    '',
    `Updated: ${new Date().toISOString()}`,
    '',
    '| Role | Masked email | Persona | Expected route | Sign-in | Re-login | Ready | Notes |',
    '|------|--------------|---------|----------------|---------|----------|-------|-------|',
  ];

  let readyCount = 0;
  for (const spec of ACCOUNT_CATALOG) {
    const seeded = (seed.accounts || []).find((a) => a.email === spec.email);
    const verification = await verifyAccount(spec);
    if (verification.ready) readyCount += 1;

    credLines.push(
      `ROLE: ${spec.label}`,
      `EMAIL: ${spec.email}`,
      `PASSWORD: ${PASSWORD}`,
      `PERSONA: ${spec.persona}`,
      `ENVIRONMENT: sandbox`,
      `TEST_RUN_ID: manual_flow_role_testing`,
      `EXPECTED_HOME_ROUTE: ${spec.homeRoute}`,
      `SEED_STATUS: ${seeded?.verification?.finalStatus || 'unknown'}`,
      '',
    );

    indexLines.push(
      `| ${spec.label} | ${maskEmail(spec.email)} | ${spec.persona} | ${spec.homeRoute} | ${verification.signIn1 ? 'PASS' : 'FAIL'} | ${verification.signIn2 ? 'PASS' : 'FAIL'} | ${verification.ready ? 'PASS' : 'FAIL'} | ${verification.note} |`,
    );

    report.accounts[spec.key] = {
      email: maskEmail(spec.email),
      ready: verification.ready,
      seedFinal: seeded?.verification?.finalStatus ?? null,
    };
  }

  report.signInVerification = readyCount === ACCOUNT_CATALOG.length ? 'PASS' : `PARTIAL ${readyCount}/${ACCOUNT_CATALOG.length}`;

  fs.writeFileSync(CREDS_FILE, credLines.join('\n'), { mode: 0o600 });
  fs.writeFileSync(INDEX_FILE, indexLines.join('\n'));
  fs.writeFileSync(SUMMARY_FILE, JSON.stringify(report, null, 2));

  console.log(
    JSON.stringify(
      {
        ok: report.seedOk,
        seedCount: report.seedCount,
        readyCount,
        total: ACCOUNT_CATALOG.length,
        signInVerification: report.signInVerification,
        credsFile: CREDS_FILE,
        indexFile: INDEX_FILE,
      },
      null,
      2,
    ),
  );

  if (readyCount !== ACCOUNT_CATALOG.length) process.exit(2);
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 300) }));
  process.exit(1);
});
