/**
 * Ensure stable localhost App Check debug token + token server on :5099.
 * Never prints token values.
 *
 * Usage:
 *   node tool/bootstrap_app_check_localhost.js
 *   node tool/bootstrap_app_check_localhost.js --daemon
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { execFileSync } = require('child_process');

const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, '.tool-results/runtime');
const TOKEN_FILE = path.join(
  process.env.LOCALAPPDATA || process.env.HOME || OUT,
  'Cleanza',
  'app_check_debug.token',
);
const WEB_APP_ID = '1:257449390490:web:7d6bb2082820a0336f4a23';
const PROJECT = 'cleanza-d4662';
const PROJECT_NUMBER = '257449390490';
const SETUP_PORT = 5099;
const TOKEN_RE = /([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/i;

function readApiKey() {
  const src = fs.readFileSync(path.join(REPO, 'lib/firebase_options.dart'), 'utf8');
  return src.match(/apiKey:\s*'([^']+)'/)?.[1];
}

async function cliBearer() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const refresh = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refresh) throw new Error('firebase_cli_auth_unavailable');
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  return (await firebaseAuth.getAccessToken(refresh, [])).access_token;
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
        res.on('end', () => resolve({ status: res.statusCode, body: raw }));
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function registerToken(token, bearer) {
  const parents = [
    `projects/${PROJECT_NUMBER}/apps/${WEB_APP_ID}`,
    `projects/${PROJECT}/apps/${WEB_APP_ID}`,
  ];
  for (const parent of parents) {
    for (const version of ['v1', 'v1beta']) {
      const res = await postJson(
        `https://firebaseappcheck.googleapis.com/${version}/${parent}/debugTokens`,
        { displayName: 'Cleanza localhost', token },
        { Authorization: `Bearer ${bearer}` },
      );
      if (res.status < 400) return true;
      if (/ALREADY_EXISTS|already exists/i.test(res.body || '')) return true;
    }
  }
  return false;
}

async function exchangeToken(token) {
  const apiKey = readApiKey();
  const res = await postJson(
    `https://firebaseappcheck.googleapis.com/v1/projects/${PROJECT}/apps/${WEB_APP_ID}:exchangeDebugToken?key=${apiKey}`,
    { debug_token: token },
  );
  return res.status === 200;
}

async function loadStableToken(bearer) {
  fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true });
  if (fs.existsSync(TOKEN_FILE)) {
    const existing = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    if (existing && TOKEN_RE.test(existing) && (await exchangeToken(existing))) {
      return existing;
    }
  }
  return null;
}

function startTokenServer(token) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const pathOnly = (req.url || '').split('?')[0];
      const cors = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      };
      if (req.method === 'OPTIONS') {
        res.writeHead(204, cors);
        res.end();
        return;
      }
      if (pathOnly === '/token') {
        res.writeHead(200, {
          ...cors,
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(token);
        return;
      }
      res.writeHead(404, cors);
      res.end();
    });
    server.listen(SETUP_PORT, '127.0.0.1', () => resolve(server));
  });
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const daemon = process.argv.includes('--daemon');
  let bearer;
  try {
    bearer = await cliBearer();
  } catch (e) {
    console.log(
      JSON.stringify({
        ok: false,
        error: 'firebase_cli_auth_unavailable',
        hint: 'Run firebase login, then retry bootstrap_app_check_localhost.js',
      }),
    );
    process.exit(2);
  }

  let token = await loadStableToken(bearer);
  if (!token) {
    console.log(
      JSON.stringify({
        ok: false,
        needsRegistration: true,
        hint:
          'Stable token missing or unregistered. Run: node tool/localhost_app_check_demo.js once, ' +
          'or register token in Firebase Console → App Check → Web app → Manage debug tokens.',
        setupUrl: 'http://localhost:5000/app_check_local_setup.html',
      }),
    );
    process.exit(2);
  }

  // loadStableToken returns a token only after exchangeDebugToken succeeds.
  // That successful exchange is authoritative proof that Firebase already
  // recognizes the token. Re-registering the same token can return a
  // duplicate/token-limit response and must not prevent the localhost daemon
  // from starting.
  const exchangeOk = await exchangeToken(token);
  if (!exchangeOk) {
    console.log(
      JSON.stringify({
        ok: false,
        needsRegistration: true,
        hint: 'exchangeDebugToken failed — prune old debug tokens in Firebase Console.',
      }),
    );
    process.exit(2);
  }

  const server = await startTokenServer(token);
  const report = {
    ok: true,
    exchangeOk: true,
    tokenServerPort: SETUP_PORT,
    webAppId: WEB_APP_ID,
    projectId: PROJECT,
    setupUrl: 'http://localhost:5000/app_check_local_setup.html',
    stableTokenFile: 'LOCALAPPDATA\\Cleanza\\app_check_debug.token',
  };
  fs.writeFileSync(path.join(OUT, 'app-check-localhost-bootstrap.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));

  if (daemon) {
    const pidPath = path.join(OUT, 'app-check-token-server.pid');
    fs.writeFileSync(pidPath, String(process.pid), 'utf8');
    process.on('SIGINT', () => {
      server.close();
      process.exit(0);
    });
    return;
  }

  server.close();
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 200) }));
  process.exit(1);
});
