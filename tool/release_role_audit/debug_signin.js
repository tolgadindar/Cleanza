const https = require('https');
const fs = require('fs');
const path = require('path');
const REPO = path.resolve(__dirname, '../..');
const apiKey = fs.readFileSync(path.join(REPO, 'lib/firebase_options.dart'), 'utf8').match(/apiKey:\s*'([^']+)'/)?.[1];

function signIn(email, password) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ email, password, returnSecureToken: true });
    const req = https.request(
      { hostname: 'identitytoolkit.googleapis.com', path: `/v1/accounts:signInWithPassword?key=${apiKey}`, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } },
      (res) => { let raw = ''; res.on('data', (c) => (raw += c)); res.on('end', () => resolve({ status: res.statusCode, raw: raw.slice(0, 300) })); },
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

(async () => {
  const r1 = await signIn('cleanza.supertest@cleanza.com.tr', process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!');
  const creds = fs.readFileSync(path.join(REPO, '.tool-results/release-role-audit/TEST_ACCOUNT_CREDENTIALS.local.txt'), 'utf8');
  const blocks = creds.split(/\n\n+/);
  const std = blocks.find((b) => b.includes('Standard Provider'));
  const email = std.match(/EMAIL: (.+)/)?.[1];
  const password = std.match(/PASSWORD: (.+)/)?.[1];
  const r2 = await signIn(email, password);
  console.log(JSON.stringify({ supertest: r1, releaseStandard: { status: r2.status, snippet: r2.raw } }, null, 2));
})();
