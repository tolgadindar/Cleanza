/**
 * Single-request live acceptance for customer job creation cleanup gate.
 */
const path = require('path');
const fs = require('fs');
const {
  ensureSandboxMarketLocation,
  resetCreateJobRateLimit,
  firebaseCliAccessToken,
  PROJECT,
} = require('../customer_wizard_e2e/sandbox_fixtures');

const OUT = path.resolve(__dirname, '../../.tool-results/customer-live-runtime-cleanup');
const CUSTOMER_EMAIL = 'customer.test@cleanza.com.tr';
const CUSTOMER_PASSWORD = 'CleanzaTest123!';
const CUSTOMER_UID = 'hOcscMEUWSepn591Vk3YoXDlyyJ3';

async function callCallable(name, idToken, data) {
  const https = require('https');
  const body = JSON.stringify({ data });
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: 'us-central1-cleanza-d4662.cloudfunctions.net',
        path: `/${name}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(raw || '{}');
            if (res.statusCode >= 400 || parsed.error) {
              reject(new Error(JSON.stringify(parsed.error || parsed).slice(0, 1200)));
            } else {
              resolve(parsed.result ?? parsed);
            }
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function signIn(email, password) {
  const apiKeyResolved = 'AIzaSyCTCTd8j_YD14hZCfk1NVjUK8wF3-U1zo8';
  const https = require('https');
  const body = JSON.stringify({
    email,
    password,
    returnSecureToken: true,
  });
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: 'identitytoolkit.googleapis.com',
        path: `/v1/accounts:signInWithPassword?key=${apiKeyResolved}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(raw);
            if (parsed.error) reject(new Error(parsed.error.message));
            else resolve(parsed);
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const auth = await signIn(CUSTOMER_EMAIL, CUSTOMER_PASSWORD);
  const idToken = auth.idToken;
  const testRunId = `legal_gate_${CUSTOMER_UID}`;

  await ensureSandboxMarketLocation(testRunId);
  await resetCreateJobRateLimit(CUSTOMER_UID);

  let resetResult = null;
  try {
    resetResult = await callCallable('resetSandboxCustomerJobTestState', idToken, {
      targetUid: CUSTOMER_UID,
      testRunId,
      dryRun: false,
    });
  } catch (e) {
    resetResult = { error: String(e.message || e) };
  }

  const availability = await callCallable('checkCustomerServiceAvailability', idToken, {
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    categoryId: 'kapi_pencere',
    categoryName: 'Kapı / Pencere',
    serviceId: 'sineklik',
    serviceName: 'Sineklik',
    requiresDiscovery: false,
    environment: 'sandbox',
    testRunId,
    isTestData: true,
  });

  const result = {
    at: new Date().toISOString(),
    project: PROJECT,
    customerUid: CUSTOMER_UID,
    testRunId,
    resetResult,
    availability,
    note: 'Callable probe only — browser UI acceptance required for full PASS',
  };

  fs.writeFileSync(path.join(OUT, 'callable-probe.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
