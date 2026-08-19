const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const scanRoots = ['lib/screens', 'lib/features'];

// These screens are intentionally unauthenticated, public-document surfaces,
// or internal test tools. They must not expose the signed-in account menu.
const allowedRawHeaderFiles = new Set([
  'lib/features/auth/view/login_view.dart',
  'lib/screens/contract_engine_test_center_screen.dart',
  'lib/screens/contract_screen.dart',
  'lib/screens/crm/crm_test_tools_screen.dart',
  'lib/screens/faq_screen.dart',
  'lib/screens/legal/legal_document_viewer_screen.dart',
  'lib/screens/legal/legal_release_document_screen.dart',
  'lib/screens/legal/prohibited_conduct_policy_screen.dart',
  'lib/screens/legal/public_legal_documents_screen.dart',
  'lib/screens/login_screen.dart',
  'lib/screens/project_architecture_test_center_screen.dart',
  'lib/screens/provider_auth_test_center_screen.dart',
  'lib/screens/register_screen.dart',
  'lib/screens/super_test_flow_screen.dart',
  'lib/screens/teams/team_system_test_center_screen.dart',
]);

function dartFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return dartFiles(full);
    return entry.isFile() && entry.name.endsWith('.dart') ? [full] : [];
  });
}

const violations = [];
const intentional = [];
for (const relativeRoot of scanRoots) {
  for (const file of dartFiles(path.join(root, relativeRoot))) {
    const relative = path.relative(root, file).replaceAll('\\', '/');
    const source = fs.readFileSync(file, 'utf8');
    const hasRawHeader = /appBar:\s*AppBar\s*\(|SliverAppBar\s*\(/.test(source);
    if (!hasRawHeader) continue;
    if (allowedRawHeaderFiles.has(relative)) intentional.push(relative);
    else violations.push(relative);
  }
}

const staleAllowlist = [...allowedRawHeaderFiles].filter(
  (file) => !intentional.includes(file),
);

console.log(
  JSON.stringify(
    {
      status: violations.length === 0 && staleAllowlist.length === 0 ? 'PASS' : 'FAIL',
      authenticatedViolations: violations,
      intentionalPublicAuthOrTestHeaders: intentional.length,
      staleAllowlist,
    },
    null,
    2,
  ),
);

if (violations.length || staleAllowlist.length) process.exit(1);
