/**
 * Web P2 Step 3 static security validation (no deploy, no secrets printed).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

const results = {
  secretPatterns: [],
  testPasswordPatterns: [],
  appCheckTokenLogs: [],
  legacyAdminRoutes: [],
  firebaseValid: false,
};

// firebase.json
try {
  JSON.parse(read('firebase.json'));
  results.firebaseValid = true;
} catch {
  results.firebaseValid = false;
}

const scanRoots = ['lib', 'web', 'web-landing/app', 'web-landing/components', 'build/web'].filter((r) =>
  fs.existsSync(path.join(root, r)),
);

const skipFiles = new Set([
  path.join(root, 'lib', 'firebase_options.dart'),
  path.join(root, 'lib', 'core', 'test_accounts', 'test_account_constants.dart'),
]);

const text = scanRoots
  .flatMap((r) => walk(path.join(root, r)))
  .filter((f) => !skipFiles.has(f))
  .map((f) => {
  if (!/\.(dart|js|html|json|tsx?)$/.test(f)) return '';
  try {
    return fs.readFileSync(f, 'utf8');
  } catch {
    return '';
  }
}).join('\n');

const secretRes = [
  /sk_live_[0-9a-zA-Z]+/g,
  /BEGIN (?:RSA )?PRIVATE KEY/g,
];
// Firebase web API keys in compiled main.dart.js are public client config (not server secrets).
const allowPublicFirebaseKey = (file, match) =>
  file.replace(/\\/g, '/').endsWith('build/web/main.dart.js') && match.startsWith('AIza');
for (const re of secretRes) {
  const hits = text.match(re);
  if (hits) results.secretPatterns.push(...hits.map(() => '[redacted-match]'));
}

const pwdRes = [/TEST_ACCOUNT_PASSWORD\s*=\s*['"][^'"]+['"]/gi];
for (const re of pwdRes) {
  const hits = text.match(re);
  if (hits) results.testPasswordPatterns.push(...[...new Set(hits)].map(() => '[pattern]'));
}

const tokenLog = read('lib/core/firebase/app_check_bootstrap.dart');
if (/getToken|appCheckToken/i.test(tokenLog)) {
  results.appCheckTokenLogs.push('bootstrap may log tokens');
}

const firebase = read('firebase.json');
if (/web-admin|web-app/.test(firebase)) {
  results.legacyAdminRoutes.push('legacy stack in firebase.json');
}

const adminHosting = JSON.parse(firebase).hosting?.find((h) => h.target === 'admin');
const adminHeaders = JSON.stringify(adminHosting?.headers ?? []);
if (!adminHeaders.includes('noindex')) {
  results.legacyAdminRoutes.push('admin missing noindex');
}

const ok =
  results.firebaseValid &&
  results.secretPatterns.length === 0 &&
  results.testPasswordPatterns.length === 0 &&
  results.appCheckTokenLogs.length === 0 &&
  results.legacyAdminRoutes.length === 0;

console.log(JSON.stringify({ ok, ...results }, null, 2));
process.exit(ok ? 0 : 1);
