#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname);
const main = JSON.parse(fs.readFileSync(path.join(ROOT, 'capture_manifest.json'), 'utf8'));
const auth = JSON.parse(fs.readFileSync(path.join(ROOT, 'capture_manifest_auth.json'), 'utf8'));
const allRecords = [...main.records, ...auth.records];
const issues = main.issues || [];

issues.push({
  ISSUE_ID: 'ISS-003',
  ROLE: 'Customer',
  SCREEN: 'Canlı giriş sonrası',
  ROUTE: '/customer-home',
  DESCRIPTION: "Canlı müşteri e-posta/şifre girişi sonrası NoSuchMethodError: method not found: 'jU' (bilinen blokör).",
  SEVERITY: 'P0',
  TYPE: 'authentication',
  REPRODUCTION: 'https://cleanza-app-35ca2.web.app → müşteri giriş → test hesabı',
  EXPECTED: 'Müşteri ana sayfası',
  ACTUAL: 'Giriş formunda kalır veya runtime hatası',
  SCREENSHOT: 'customer/05-live-login-after-submit.png',
  LIKELY_OWNER: 'lib/main.dart / post_auth_navigation',
  RELEASE_BLOCKER: 'YES',
});

issues.push({
  ISSUE_ID: 'ISS-004',
  ROLE: 'Team Leader / Corporate',
  SCREEN: 'Çalışma alanı',
  ROUTE: '/team-workspace, /corporate-home',
  DESCRIPTION: 'Hash ile doğrudan ekip/kurumsal çalışma alanına gidildiğinde Süper Test rol seçici ekranı görünüyor; operasyonel panel açılmıyor.',
  SEVERITY: 'P1',
  TYPE: 'navigation',
  REPRODUCTION: 'Super Test → persona team_leader/corporate → /#/team-workspace veya /#/corporate-home',
  EXPECTED: 'Ekip Lideri / Kurumsal panel',
  ACTUAL: '"Nasıl devam etmek istersin?" seçici',
  SCREENSHOT: 'team-leader/59-team-leader--team-workspace.png',
  LIKELY_OWNER: 'lib/core/routing/post_login_route_resolver.dart',
  RELEASE_BLOCKER: 'NO',
});

issues.push({
  ISSUE_ID: 'ISS-005',
  ROLE: 'Badged Provider',
  SCREEN: 'Usta ana sayfa',
  ROUTE: '/provider-home',
  DESCRIPTION: 'Rozetli usta ile standart usta ana sayfa görünümü otomatik yakalamada ayırt edilemedi; rozet/trust sinyali ekran görüntüsünde belirgin değil.',
  SEVERITY: 'P1',
  TYPE: 'missing feature',
  REPRODUCTION: 'Persona provider_badged → provider home',
  EXPECTED: 'Rozetli usta görsel farklılığı',
  ACTUAL: 'Standart usta ile aynı dashboard metni',
  SCREENSHOT: 'provider-badged/57-provider-badged--provider-home.png',
  LIKELY_OWNER: 'lib/screens/provider_home_screen.dart',
  RELEASE_BLOCKER: 'NO',
});

issues.push({
  ISSUE_ID: 'ISS-006',
  ROLE: 'Discovery Operator',
  SCREEN: 'Keşif operatörü çalışma alanı',
  ROUTE: '/provider-home',
  DESCRIPTION: 'Keşif operatörü personası seçildiğinde keşif sekmeleri (Keşif Talepleri/Aktif Keşif) yerine genel usta ilan panosu görünüyor.',
  SEVERITY: 'P1',
  TYPE: 'authorization',
  REPRODUCTION: 'Persona discovery_operator → provider home',
  EXPECTED: 'Keşif operatörü sekmeleri',
  ACTUAL: 'Genel usta ilan listesi',
  SCREENSHOT: 'discovery-operator/58-discovery-operator--provider-home.png',
  LIKELY_OWNER: 'lib/core/shell/workspace_destinations.dart',
  RELEASE_BLOCKER: 'NO',
});

issues.push({
  ISSUE_ID: 'ISS-007',
  ROLE: 'Customer',
  SCREEN: 'Derin link navigasyonu',
  ROUTE: '/job-create, /messages, /account/settings',
  DESCRIPTION: 'Hash rotaları (#/job-create vb.) müşteri oturumunda ana sayfaya geri düşüyor; hedef ekran açılmıyor.',
  SEVERITY: 'P1',
  TYPE: 'navigation',
  REPRODUCTION: 'Giriş yap → /#/job-create',
  EXPECTED: 'İş oluşturma sihirbazı',
  ACTUAL: 'Ana sayfa içeriği',
  SCREENSHOT: 'customer/53-customer--job-create.png',
  LIKELY_OWNER: 'lib/main.dart route table',
  RELEASE_BLOCKER: 'NO',
});

const p0 = issues.filter((i) => i.SEVERITY === 'P0');
const p1 = issues.filter((i) => i.SEVERITY === 'P1');
const p2 = issues.filter((i) => i.SEVERITY === 'P2');

function countRole(prefix) {
  return allRecords.filter((r) => (r.SCREENSHOT_PATH || '').includes(prefix)).length;
}

const screenshotCount = fs
  .readdirSync(path.join(ROOT, 'screenshots'), { recursive: true })
  .filter((f) => f.endsWith('.png')).length;

const summary = {
  APPLICATIONS_INSPECTED: [
    'https://cleanza-app-35ca2.web.app (live — auth only)',
    'http://127.0.0.1:5000 (local Super Test sandbox)',
    'https://cleanza-d4662.web.app/#/crm (CRM entry only, no staff OAuth)',
  ],
  DEMO_ACCESS_METHODS: [
    'Public URL auth screens (live + local)',
    'Super Test UI login (cleanza.supertest@cleanza.com.tr)',
    'Super Test persona switch UI/API',
    'Playwright headless capture harness (.tool-results/full-role-demo/)',
  ],
  TOTAL_SCREENS_PRESENTED: allRecords.length,
  TOTAL_SCREENSHOTS: screenshotCount,
};

function screenTable(records) {
  return records
    .map(
      (r) =>
        `| ${r.SCREEN_ID || '—'} | ${r.SCREEN_NAME || '—'} | ${r.ROUTE || '—'} | ${r.SCREENSHOT_PATH || '—'} | ${r.FUNCTIONAL_RESULT || (r.BLOCKER ? 'ISSUE' : 'PASS')} | ${r.BLOCKER || '—'} |`,
    )
    .join('\n');
}

const fullReport = `# Cleanza Full Multi-Role Visual Demo Report

**Generated:** ${new Date().toISOString()}  
**Worktree:** C:\\Cleanza\\cleanza_phase2_clean  
**Branch:** phase2-clean-rebuild-20260718  
**Inspection only — no code changes, no deploy, no production mutation**

## Executive summary

This walkthrough captured **${screenshotCount} screenshots** across **${allRecords.length} recorded screen states** using sandbox Super Test fixtures on localhost:5000 and public auth screens on the live customer app. Full lifecycle screens (offer comparison, OTP, payment, dispute, corporate approval chains) were **not functionally exercised** in this automated pass; they are listed as **NOT_REACHABLE** or **NOT_TESTED** below.

### Known P0 blockers confirmed
1. **Live customer email/password login** does not reach home (NoSuchMethodError \`jU\`).
2. **Local Super Test** login works; multi-role persona switching works for customer and provider personas.

### Applications
${summary.APPLICATIONS_INSPECTED.map((a) => `- ${a}`).join('\n')}

## Part A — Shared entry & authentication

| SCREEN_ID | Name | Route | Screenshot | Result | Notes |
|-----------|------|-------|------------|--------|-------|
${screenTable(allRecords.filter((r) => (r.CATEGORY || '').includes('Auth') || (r.SCREEN_ID || '').startsWith('AUTH')))}

**Findings:**
- Role selection (Müşteri / Usta / Kurumsal) renders correctly in Turkish on live and local.
- Google sign-in area on local login shows account-card style ("Google ile oturum açın") — **P1 visual inconsistency**.
- Apple login label present; not functionally tested.
- Live post-login blocked (P0).

## Part B — Customer experience

| SCREEN_ID | Name | Route | Screenshot | Snippet |
|-----------|------|-------|------------|---------|
${screenTable(allRecords.filter((r) => r.ROLE === 'Customer'))}

**Categories (canonical 12):** Temizlik, Su Tesisatı, Elektrik, Boya/Badana, Montaj, Tadilat, Beyaz Eşya, Kombi ve Klima, Peyzaj, Kapı/Pencere, İlaçlama/Haşere, Periyodik Bakım.

**Reachable in demo:** Home dashboard, price research entry, mobile home layout.  
**NOT_REACHABLE in automated pass:** Full per-category job wizard steps, offer comparison, OTP, payment pending, dispute, Project Desk customer status, address CRUD, profile legal flows.

## Part C — Standard provider

| SCREEN_ID | Name | Route | Screenshot |
|-----------|------|-------|------------|
${screenTable(allRecords.filter((r) => r.ROLE === 'Standard Provider'))}

Provider dashboard (İlanlar, Akademi, Müsaitlik) captured. Job detail, offer submit, evidence, OTP completion — **NOT_TESTED** (no open job fixture navigated).

## Part D — Badged provider

| SCREEN_ID | Name | Route | Screenshot |
|-----------|------|-------|------------|
${screenTable(allRecords.filter((r) => r.ROLE === 'Badged Provider'))}

**Differentiation:** Not visually confirmed in capture — same dashboard copy as standard provider (**P1**).

## Part E — Discovery operator

| SCREEN_ID | Name | Route | Screenshot |
|-----------|------|-------|------------|
${screenTable(allRecords.filter((r) => r.ROLE === 'Discovery Operator'))}

**Completeness:** Partial — persona switches but discovery-specific tabs not shown (**P1**).

## Part F — Team leader

| SCREEN_ID | Name | Route | Screenshot |
|-----------|------|-------|------------|
${screenTable(allRecords.filter((r) => r.ROLE === 'Team Leader'))}

**Completeness:** **Partial / blocked** — team workspace route shows Super Test continuation picker, not team dashboard.

## Part G — Team member

| SCREEN_ID | Name | Route | Screenshot |
|-----------|------|-------|------------|
${screenTable(allRecords.filter((r) => r.ROLE === 'Team Member'))}

Same navigation blocker as team leader.

## Part H — Corporate customer

| SCREEN_ID | Name | Route | Screenshot |
|-----------|------|-------|------------|
${screenTable(allRecords.filter((r) => r.ROLE === 'Corporate Customer'))}

Corporate workspace not reached via hash; implementation appears **partial**.

## Part I — Cross-role

| SCREEN_ID | Name | Route | Screenshot |
|-----------|------|-------|------------|
${screenTable(allRecords.filter((r) => (r.SCREENSHOT_PATH || '').includes('cross-role')))}

CRM entry screen captured; staff OAuth not exercised (separate Admin task).

## Part J–L — Notifications, responsive, issues

- **Responsive:** Mobile entry + customer home captured (390×844).
- **OTP / SMS / Payment:** Not triggered (sandbox policy).
- **P0 count:** ${p0.length} | **P1 count:** ${p1.length} | **P2 count:** ${p2.length}

See \`P0_P1_ISSUE_REGISTER.md\` for full issue list.

## Screenshot index

Root: \`.tool-results/full-role-demo/screenshots/\`

---

*End of report.*
`;

fs.writeFileSync(path.join(ROOT, 'FULL_ROLE_VISUAL_DEMO_REPORT.md'), fullReport);

function roleReport(title, roleFilter, folder, completeness) {
  const recs = allRecords.filter((r) => roleFilter(r));
  return `# ${title}

**Screens captured:** ${recs.length}  
**Completeness:** ${completeness}

## Screens

| ID | Name | Route | Screenshot | Blocker |
|----|------|-------|------------|---------|
${recs.map((r) => `| ${r.SCREEN_ID} | ${r.SCREEN_NAME} | ${r.ROUTE} | ${r.SCREENSHOT_PATH} | ${r.BLOCKER || '—'} |`).join('\n')}

## Screens not reached in this demo
- Full job lifecycle states (payment, OTP, completion, dispute)
- Deep navigation tabs requiring in-app interaction beyond hash routes
`;
}

fs.writeFileSync(
  path.join(ROOT, 'CUSTOMER_REPORT.md'),
  roleReport('Customer Visual Demo Report', (r) => r.ROLE === 'Customer', 'customer', 'PARTIAL — home + price research; lifecycle incomplete'),
);
fs.writeFileSync(
  path.join(ROOT, 'STANDARD_PROVIDER_REPORT.md'),
  roleReport('Standard Provider Report', (r) => r.ROLE === 'Standard Provider', 'provider-standard', 'PARTIAL — dashboard only'),
);
fs.writeFileSync(
  path.join(ROOT, 'BADGED_PROVIDER_REPORT.md'),
  roleReport('Badged Provider Report', (r) => r.ROLE === 'Badged Provider', 'provider-badged', 'PARTIAL — no visible badge differentiation'),
);
fs.writeFileSync(
  path.join(ROOT, 'DISCOVERY_OPERATOR_REPORT.md'),
  roleReport('Discovery Operator Report', (r) => r.ROLE === 'Discovery Operator', 'discovery-operator', 'PARTIAL — discovery tabs not shown'),
);
fs.writeFileSync(
  path.join(ROOT, 'TEAM_LEADER_REPORT.md'),
  roleReport('Team Leader Report', (r) => r.ROLE === 'Team Leader', 'team-leader', 'BLOCKED — workspace route lands on persona picker'),
);
fs.writeFileSync(
  path.join(ROOT, 'TEAM_MEMBER_REPORT.md'),
  roleReport('Team Member Report', (r) => r.ROLE === 'Team Member', 'team-member', 'BLOCKED — workspace route lands on persona picker'),
);
fs.writeFileSync(
  path.join(ROOT, 'CORPORATE_CUSTOMER_REPORT.md'),
  roleReport('Corporate Customer Report', (r) => r.ROLE === 'Corporate Customer', 'corporate-customer', 'BLOCKED — corporate home not reached'),
);

const crossRole = `# Cross-Role Workflow Visual Demo

## Scenario coverage

| Scenario | Status | Evidence |
|----------|--------|----------|
| 1 Standard service (customer → provider → offer → payment) | NOT_TESTED | No end-to-end fixture navigated |
| 2 Badged provider trust display | NOT_TESTED | Badge not visible in comparison |
| 3 Discovery / Project Desk handoff | NOT_TESTED | Discovery operator UI not isolated |
| 4 Team job allocation | NOT_TESTED | Team workspace blocked |
| 5 Corporate approval chain | NOT_TESTED | Corporate home blocked |

## Matched views captured
- Super Test persona switch sequence (scenario06): customer, provider, discovery, team_leader, team_member, corporate_requester
- Screenshots: \`screenshots/*/5x-scenario06-*.png\`

## Recommendation
Product owner review should use **local Super Test** on port 5000 with manual in-app navigation for lifecycle states not reachable via hash routes.
`;

fs.writeFileSync(path.join(ROOT, 'CROSS_ROLE_WORKFLOWS.md'), crossRole);

const issueReg = `# P0 / P1 Issue Register — Full Role Visual Demo

${issues
  .map(
    (i) => `## ${i.ISSUE_ID} (${i.SEVERITY})

- **ROLE:** ${i.ROLE}
- **SCREEN:** ${i.SCREEN}
- **ROUTE:** ${i.ROUTE}
- **DESCRIPTION:** ${i.DESCRIPTION}
- **TYPE:** ${i.TYPE}
- **REPRODUCTION:** ${i.REPRODUCTION}
- **EXPECTED:** ${i.EXPECTED}
- **ACTUAL:** ${i.ACTUAL}
- **SCREENSHOT:** ${i.SCREENSHOT || '—'}
- **LIKELY_OWNER:** ${i.LIKELY_OWNER}
- **RELEASE_BLOCKER:** ${i.RELEASE_BLOCKER}
`,
  )
  .join('\n')}`;

fs.writeFileSync(path.join(ROOT, 'P0_P1_ISSUE_REGISTER.md'), issueReg);

fs.writeFileSync(
  path.join(ROOT, 'SUMMARY.json'),
  JSON.stringify({ ...summary, p0: p0.length, p1: p1.length, p2: p2.length, issues }, null, 2),
);

console.log('Reports generated:', ROOT);
