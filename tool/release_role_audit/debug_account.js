const fs = require('fs');
const path = require('path');
const https = require('https');

const REPO = path.resolve(__dirname, '../..');
const apiKey = fs.readFileSync(path.join(REPO, 'lib/firebase_options.dart'), 'utf8').match(/apiKey:\s*'([^']+)'/)?.[1];
const projectId = fs.readFileSync(path.join(REPO, 'lib/firebase_options.dart'), 'utf8').match(/projectId:\s*'([^']+)'/)?.[1];

function post(pathSuffix, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = https.request(
      { hostname: 'identitytoolkit.googleapis.com', path: `${pathSuffix}?key=${apiKey}`, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } },
      (res) => { let raw = ''; res.on('data', (c) => (raw += c)); res.on('end', () => resolve({ status: res.statusCode, body: raw })); },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

(async () => {
  const creds = fs.readFileSync(path.join(REPO, '.tool-results/release-role-audit/TEST_ACCOUNT_CREDENTIALS.local.txt'), 'utf8');
  const email = creds.match(/EMAIL: (release\.provider\.standard@cleanza\.com\.tr)/)?.[1];
  const password = creds.match(/PASSWORD: (.+)/)?.[1];
  const signIn = await post('/v1/accounts:signInWithPassword', { email, password, returnSecureToken: true });
  const parsed = JSON.parse(signIn.body);
  const uid = parsed.localId;
  const token = parsed.idToken;
  const docRes = await new Promise((resolve, reject) => {
    https.get(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${uid}`, { headers: { Authorization: `Bearer ${token}` } }, (res) => {
      let raw = ''; res.on('data', (c) => (raw += c)); res.on('end', () => resolve({ status: res.statusCode, raw }));
    }).on('error', reject);
  });
  console.log(JSON.stringify({ signInStatus: signIn.status, uid, docStatus: docRes.status, docSnippet: docRes.raw.slice(0, 500) }, null, 2));
})().catch(console.error);
