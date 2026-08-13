/** Read-only deployed iyzico Functions environment/secret-version matrix. */
const https = require('https');
const path = require('path');
const { execFileSync } = require('child_process');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const FUNCTIONS = [
  'createIyzicoCheckoutSession',
  'createChangeOrderCheckoutSession',
  'iyzicoPaymentCallback',
  'retrieveIyzicoPaymentStatus',
  'ensureIyzicoSubMerchant',
  'approveIyzicoProviderRelease',
  'verifyIyzicoPaymentForJob',
  'reverseIyzicoPayment',
];

async function accessToken() {
  const raw = execFileSync(
    'cmd.exe',
    ['/d', '/s', '/c', 'firebase.cmd login:list --json'],
    { encoding: 'utf8', windowsHide: true },
  );
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('Firebase CLI refresh token unavailable.');
  const firebaseAuth = require(
    path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'),
  );
  return (await firebaseAuth.getAccessToken(refreshToken, [])).access_token;
}

function getJson(url, token) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    https
      .get(
        {
          hostname: target.hostname,
          path: target.pathname + target.search,
          headers: { Authorization: `Bearer ${token}` },
        },
        (response) => {
          let raw = '';
          response.on('data', (chunk) => (raw += chunk));
          response.on('end', () => {
            let body;
            try {
              body = JSON.parse(raw);
            } catch (_) {
              body = raw;
            }
            resolve({ status: response.statusCode, body });
          });
        },
      )
      .on('error', reject);
  });
}

async function main() {
  const token = await accessToken();
  const matrix = [];
  for (const functionName of FUNCTIONS) {
    const response = await getJson(
      `https://cloudfunctions.googleapis.com/v2/projects/${PROJECT}/locations/${REGION}/functions/${functionName}`,
      token,
    );
    if (response.status !== 200) {
      matrix.push({ functionName, status: response.status, deployed: false });
      continue;
    }
    const config = response.body.serviceConfig || {};
    const env = config.environmentVariables || {};
    matrix.push({
      functionName,
      deployed: true,
      updateTime: response.body.updateTime,
      revision: config.revision,
      environment: env.IYZICO_ENVIRONMENT || null,
      baseUrl: env.IYZICO_BASE_URL || null,
      callbackUrl: env.IYZICO_CALLBACK_URL || null,
      secretVersions: Object.fromEntries(
        (config.secretEnvironmentVariables || [])
          .filter((item) => item.key === 'IYZICO_API_KEY' || item.key === 'IYZICO_SECRET_KEY')
          .map((item) => [item.key, item.version]),
      ),
    });
  }
  const deployed = matrix.filter((item) => item.deployed);
  const environmentPairs = [
    ...new Set(deployed.map((item) => `${item.environment}|${item.baseUrl}`)),
  ];
  console.log(
    JSON.stringify(
      {
        project: PROJECT,
        readOnly: true,
        allDeployed: deployed.length === FUNCTIONS.length,
        consistentEnvironment: environmentPairs.length === 1,
        environmentPairs,
        matrix,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
