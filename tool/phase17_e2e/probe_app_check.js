/** Quick App Check exchange probe for Phase 17 live harness. */
const crypto = require('crypto');
const https = require('https');
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');

const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const src = fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8');
const apiKey = src.match(/apiKey:\s*'([^']+)'/)[1];
const projectId = src.match(/projectId:\s*'([^']+)'/)[1];

function post(url, body, headers = {}) {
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
        res.on('end', () => resolve({ status: res.statusCode, body: raw }));
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

(async () => {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], { encoding: 'utf8' });
  const refresh = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  const bearer = (await firebaseAuth.getAccessToken(refresh, [])).access_token;
  const token = crypto.randomUUID();
  const reg = await post(
    `https://firebaseappcheck.googleapis.com/v1/projects/257449390490/apps/${WEB_APP_ID}/debugTokens`,
    { displayName: 'phase17_probe', token },
    { Authorization: `Bearer ${bearer}` },
  );
  const ex1 = await post(
    `https://firebaseappcheck.googleapis.com/v1/projects/${projectId}/apps/${WEB_APP_ID}:exchangeDebugToken?key=${apiKey}`,
    { debug_token: token },
  );
  const ex2 = await post(
    `https://firebaseappcheck.googleapis.com/v1/projects/257449390490/apps/${WEB_APP_ID}:exchangeDebugToken?key=${apiKey}`,
    { debug_token: token },
  );
  console.log(JSON.stringify({ regStatus: reg.status, ex1Status: ex1.status, ex1: ex1.body.slice(0, 200), ex2Status: ex2.status, ex2: ex2.body.slice(0, 200) }));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
