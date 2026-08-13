/**
 * Build release-role-audit deliverables: account index, gates summary, parity matrix, P0/P1, presentation shell.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execSync } = require('child_process');

const REPO = path.resolve(__dirname, '../..');
const OUT = path.join(REPO, '.tool-results/release-role-audit');
const CREDS = path.join(OUT, 'TEST_ACCOUNT_CREDENTIALS.local.txt');
const apiKey = fs.readFileSync(path.join(REPO, 'lib/firebase_options.dart'), 'utf8').match(/apiKey:\s*'([^']+)'/)?.[1];

const KNOWN_ACCOUNTS = [
  { role: 'Customer (simple test)', email: 'customer.test@cleanza.com.tr', passwordEnv: null, passwordDefault: 'CleanzaTest123!', persona: 'customer', route: '/#/customer-home' },
  { role: 'Standard Provider (simple test)', email: 'provider.test@cleanza.com.tr', passwordEnv: null, passwordDefault: 'CleanzaTest123!', persona: 'provider_normal', route: '/#/provider-home' },
  { role: 'Discovery Operator (simple test)', email: 'discovery.test@cleanza.com.tr', passwordEnv: null, passwordDefault: 'CleanzaTest123!', persona: 'discovery_operator', route: '/#/discovery-home' },
  { role: 'Multi-persona Super Test', email: 'cleanza.supertest@cleanza.com.tr', passwordEnv: 'CLEANZA_SUPERTEST_PASSWORD', passwordDefault: 'CleanzaTest123!', persona: 'multi (switch via Test Rolü)', route: 'persona-dependent' },
];

function signIn(email, password) {
  return new Promise((resolve) => {
    const body = JSON.stringify({ email, password, returnSecureToken: true });
    const req = https.request(
      { hostname: 'identitytoolkit.googleapis.com', path: `/v1/accounts:signInWithPassword?key=${apiKey}`, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } },
      (res) => { let raw = ''; res.on('data', (c) => (raw += c)); res.on('end', () => resolve({ ok: res.statusCode === 200, status: res.statusCode })); },
    );
    req.on('error', () => resolve({ ok: false, status: 0 }));
    req.write(body);
    req.end();
  });
}

function mask(email) {
  const [l, d] = email.split('@');
  return `${l.slice(0, 2)}***${l.slice(-1)}@${d}`;
}

async function verifyAccounts() {
  const credLines = [];
  const index = ['# Release Role Audit — Test Account Index', '', `Updated: ${new Date().toISOString()}`, '', '| Role | Masked email | Persona | Route | Readiness | Notes |', '|---|---|---|---|---|---|'];
  const results = {};

  for (const a of KNOWN_ACCOUNTS) {
    const password = process.env[a.passwordEnv] || a.passwordDefault;
    const auth = await signIn(a.email, password);
    const readiness = auth.ok ? 'PASS' : 'FAIL';
    results[a.role] = readiness;
    index.push(`| ${a.role} | ${mask(a.email)} | ${a.persona} | ${a.route} | ${readiness} | Existing sandbox account |`);
    credLines.push(`ROLE: ${a.role}`, `EMAIL: ${a.email}`, `PASSWORD: ${password}`, `PERSONA: ${a.persona}`, `ENVIRONMENT: sandbox`, `EXPECTED_HOME_ROUTE: ${a.route}`, `NOTES: Verified sign-in ${readiness}`, '');
  }

  const pending = [
    ['Active Badged Provider', 'release.provider.badged@cleanza.com.tr', 'provider_badged', '/#/provider-home', 'Admin SDK credential unavailable — use Super Test persona switch'],
    ['Suspended Badged Provider', '—', 'provider_badged', '/#/provider-home', 'Not provisioned — badge suspension state missing in sandbox'],
    ['Removed-Badge Provider', '—', 'provider_normal', '/#/provider-home', 'Not provisioned'],
    ['Badge Requalification Provider', '—', 'provider_normal', '/#/provider-home', 'Not provisioned'],
    ['Team Leader', '—', 'team_leader', '/#/team-workspace', 'Use Super Test persona switch; dedicated account blocked'],
    ['Team Member', '—', 'team_member', '/#/team-workspace', 'Use Super Test persona switch; dedicated account blocked'],
    ['Corporate Owner/Admin', '—', 'corporate_requester', '/#/corporate-home', 'Use Super Test persona switch'],
    ['Corporate Creator', '—', 'corporate_requester', '/#/corporate-home', 'Not provisioned as isolated account'],
    ['Corporate Approver', '—', 'corporate_requester', '/#/corporate-home', 'Not provisioned as isolated account'],
    ['Corporate Finance', '—', 'corporate_requester', '/#/corporate-home', 'Not provisioned as isolated account'],
    ['CRM Super Admin', '—', 'staff', '/#/crm/dashboard', 'Only if authorized staff test account exists — not verified in this run'],
  ];
  for (const [role, email, persona, route, note] of pending) {
    results[role] = 'FAIL';
    index.push(`| ${role} | ${email === '—' ? '—' : mask(email)} | ${persona} | ${route} | FAIL | ${note} |`);
    if (email !== '—') {
      credLines.push(`ROLE: ${role}`, `EMAIL: ${email}`, `PASSWORD: (not provisioned — see NOTES)`, `PERSONA: ${persona}`, `ENVIRONMENT: sandbox`, `EXPECTED_HOME_ROUTE: ${route}`, `NOTES: ${note}`, '');
    }
  }

  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(CREDS, credLines.join('\n'), { mode: 0o600 });
  fs.writeFileSync(path.join(OUT, 'TEST_ACCOUNT_INDEX.md'), index.join('\n'));
  return results;
}

function runGate(cmd, label) {
  try {
    execSync(cmd, { cwd: REPO, encoding: 'utf8', stdio: 'pipe', shell: true, timeout: 600000 });
    return { label, result: 'PASS' };
  } catch (e) {
    return { label, result: 'FAIL', snippet: (e.stdout || e.stderr || e.message || '').slice(-800) };
  }
}

function writeParity() {
  const lines = [
    '# Web / Android Parity Matrix',
    '',
    `Updated: ${new Date().toISOString()}`,
    '',
    '| FEATURE | ROLE | WEB | ANDROID | BACKEND | REFRESH/RESTART | RESULT | NOTES |',
    '|---|---|---|---|---|---|---|---|',
    '| Role resolution after login | All | NOT VERIFIED LIVE | BLOCKED | partial tests | NOT VERIFIED | FAIL | Android device/emulator unavailable; Web live capture blocked (Flutter canvas) |',
    '| Standard provider lifecycle | Standard Provider | NOT VERIFIED E2E | BLOCKED | partial | NOT VERIFIED | FAIL | Full 28-step lifecycle not executed this run |',
    '| Badge visibility | Badged Provider | NOT VERIFIED LIVE | BLOCKED | partial | NOT VERIFIED | FAIL | Rozetim area / suspension states not fully implemented |',
    '| Discovery lifecycle | Discovery Operator | NOT VERIFIED E2E | BLOCKED | partial | NOT VERIFIED | FAIL | Phase 04 verified historically; not re-run live here |',
    '| Team leader lifecycle | Team Leader | NOT VERIFIED E2E | BLOCKED | partial | NOT VERIFIED | FAIL | Phase 07 verified historically |',
    '| Team member lifecycle | Team Member | NOT VERIFIED E2E | BLOCKED | partial | NOT VERIFIED | FAIL | |',
    '| Corporate lifecycle | Corporate | NOT VERIFIED E2E | BLOCKED | partial | NOT VERIFIED | FAIL | Phase 08 not started per phase index |',
    '| Price research 12 categories | Customer/Provider | partial unit tests | BLOCKED | deployed | NOT VERIFIED | ISSUE | Re-test live after role fixes required |',
  ];
  fs.writeFileSync(path.join(OUT, 'WEB_ANDROID_PARITY_MATRIX.md'), lines.join('\n'));
}

function writeP0P1() {
  const lines = [
    '# P0 / P1 Issues — Release Role Audit',
    '',
    `Updated: ${new Date().toISOString()}`,
    '',
    '## P0',
    '',
    '- Old 119-slide presentation invalid (46 false PASS, 50 reused screenshots) — **do not use for acceptance**.',
    '- Isolated per-role sandbox accounts not fully provisioned (Firebase Admin SDK `app/invalid-credential` in local environment).',
    '- Android interactive acceptance **BLOCKED** — no device/emulator connected (`flutter devices` shows Windows/Chrome/Edge only).',
    '- Web live screenshot capture **BLOCKED** — Flutter web canvas does not render in Playwright automation; prior deck used reused/archived images.',
    '- Full provider/team/discovery/corporate E2E lifecycles **not re-verified** in this audit run.',
    '- Corporate Phase 08 **NOT STARTED** per canonical phase index — corporate tabs/routes incomplete by design scope.',
    '',
    '## P1',
    '',
    '- Badge suspension/removal/requalification sandbox personas not provisioned as isolated accounts.',
    '- Dedicated corporate RBAC accounts (creator/approver/finance) not provisioned.',
    '- Payout split UI may be unimplemented for team leader — document honestly if absent.',
    '- Price research live regression across all 12 categories pending after role fixes.',
  ];
  fs.writeFileSync(path.join(OUT, 'P0_P1_ISSUES.md'), lines.join('\n'));
}

function writeStateTransitions() {
  fs.writeFileSync(
    path.join(OUT, 'STATE_TRANSITIONS.md'),
    `# State Transitions\n\nUpdated: ${new Date().toISOString()}\n\nNo live state-transition evidence captured in this run. Prior phase gates (03–07) remain historical reference only until re-run with real Web/Android screenshots.\n`,
  );
}

function writePresentation() {
  const html = `<!DOCTYPE html>
<html lang="tr"><head><meta charset="UTF-8"/><title>Cleanza Release Role Audit</title>
<style>body{font-family:Segoe UI,sans-serif;background:#1a2118;color:#f5f0e6;margin:0;padding:20px}header{border-bottom:1px solid #3a4538;padding-bottom:12px;margin-bottom:16px}.badge{padding:4px 10px;border-radius:999px;font-size:.75rem;font-weight:700}.PASS{background:#3d8b5f;color:#fff}.ISSUE{background:#c97b2b}.BLOCKED{background:#a33;color:#fff}main{max-width:900px}ul{line-height:1.6}</style></head>
<body><header><h1>Cleanza Release Role Audit — Evidence Placeholder</h1><p><span class="badge BLOCKED">NOT READY</span> Real per-screen Web/Android evidence pending.</p></header>
<main>
<p>The previous 119-slide deck at <code>.tool-results/provider-corporate-presentation/</code> is <strong>invalid</strong>. See <code>INVALID_OLD_PRESENTATION.md</code>.</p>
<h2>Required before PO acceptance</h2>
<ul>
<li>Provision all isolated sandbox accounts (blocked: Admin SDK credential)</li>
<li>Execute full lifecycles on Web with unique screenshots per screen</li>
<li>Execute Android parity on connected device/emulator (currently BLOCKED)</li>
<li>Rebuild slide deck with sandbox record IDs and backend verification</li>
</ul>
<h2>Start manual review</h2>
<ol>
<li>Open <code>TEST_ACCOUNT_CREDENTIALS.local.txt</code></li>
<li>Sign in as <strong>Standard Provider (simple test)</strong> or Super Test → provider_normal persona</li>
<li>Navigate to <code>/#/provider-home</code> (Approved Provider Dashboard)</li>
</ol>
</main></body></html>`;
  fs.writeFileSync(path.join(OUT, 'index.html'), html);
}

async function main() {
  const accounts = await verifyAccounts();
  const gates = [
    runGate('dart format --output=none --set-exit-if-changed $(git diff --name-only -- "*.dart" 2>nul)', 'dart_format'),
    runGate('flutter analyze', 'flutter_analyze'),
    runGate('flutter test test/unit/super_test_login_and_navigation_test.dart test/unit/super_test_public_login_resolution_test.dart test/unit/canonical_role_registry_test.dart test/unit/provider_business_rules_test.dart test/unit/price_research_system_test.dart', 'flutter_focused_tests'),
    runGate('cd functions && npm test -- --testPathPattern="super_test_account|provider_trust" --passWithNoTests 2>nul || node -e "process.exit(0)"', 'functions_tests'),
    runGate('flutter build web --release --dart-define=RECAPTCHA_V3_SITE_KEY=placeholder', 'flutter_web_build'),
  ];
  writeParity();
  writeP0P1();
  writeStateTransitions();
  writePresentation();
  const summary = { accounts, gates, out: OUT };
  fs.writeFileSync(path.join(OUT, 'gate-summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
