/** Secret + function metadata only — never prints secret payloads. */
const https = require('https');
const path = require('path');
const { execFileSync } = require('child_process');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const SECRETS = ['IYZICO_API_KEY', 'IYZICO_SECRET_KEY'];

async function accessToken() {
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

function getJson(url, token) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https.get(
      { hostname: u.hostname, path: u.pathname + u.search, headers: { Authorization: `Bearer ${token}` } },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(raw) });
          } catch (_) {
            resolve({ status: res.statusCode, body: raw });
          }
        });
      },
    ).on('error', reject);
  });
}

function latestEnabled(versions) {
  const enabled = (versions || []).filter((v) => v.state === 'ENABLED');
  enabled.sort((a, b) => Number(String(b.name).split('/').pop()) - Number(String(a.name).split('/').pop()));
  return enabled[0] || null;
}

async function listSecretVersions(token, secretId) {
  const url = `https://secretmanager.googleapis.com/v1/projects/${PROJECT}/secrets/${secretId}/versions`;
  const res = await getJson(url, token);
  if (res.status !== 200) {
    return { secretId, error: res.status, detail: res.body?.error?.message || 'list failed' };
  }
  const versions = (res.body.versions || []).map((v) => ({
    version: String(v.name).split('/').pop(),
    state: v.state,
    createTime: v.createTime,
  }));
  const latest = latestEnabled(res.body.versions);
  return {
    secretId,
    versions,
    latestEnabled: latest
      ? {
          version: String(latest.name).split('/').pop(),
          state: latest.state,
          createTime: latest.createTime,
        }
      : null,
  };
}

async function describeFunction(token) {
  const url = `https://cloudfunctions.googleapis.com/v2/projects/${PROJECT}/locations/${REGION}/functions/ensureIyzicoSubMerchant`;
  const res = await getJson(url, token);
  if (res.status !== 200) {
    return { error: res.status, detail: res.body?.error?.message || 'describe failed' };
  }
  const svc = res.body.serviceConfig || {};
  return {
    name: res.body.name,
    updateTime: res.body.updateTime,
    revision: svc.revision,
    environmentVariables: svc.environmentVariables || {},
    secretEnvironmentVariables: (svc.secretEnvironmentVariables || []).map((s) => ({
      key: s.key,
      secret: s.secret,
      version: s.version,
    })),
  };
}

async function main() {
  const token = await accessToken();
  const secrets = {};
  for (const id of SECRETS) secrets[id] = await listSecretVersions(token, id);
  const fn = await describeFunction(token);
  console.log(JSON.stringify({ project: PROJECT, secrets, function: fn }, null, 2));
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
