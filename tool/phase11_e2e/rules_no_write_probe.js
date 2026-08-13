/**
 * Phase 11 Firestore Rules probes via the Firebase Rules simulation API.
 *
 * The API evaluates the repository's inline rules source and expectations but
 * never commits Firestore writes. This is the safe replacement for REST PATCH
 * probes against shared Firebase data.
 *
 * Run: node --test tool/phase11_e2e/rules_no_write_probe.js
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const PROJECT = 'cleanza-d4662';

async function cliBearer() {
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

function postJson(url, body, token) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const data = JSON.stringify(body);
    const request = https.request(
      {
        hostname: target.hostname,
        path: target.pathname + target.search,
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
        },
      },
      (response) => {
        let raw = '';
        response.on('data', (chunk) => (raw += chunk));
        response.on('end', () => {
          let parsed;
          try {
            parsed = JSON.parse(raw);
          } catch (_) {
            parsed = raw;
          }
          resolve({ status: response.statusCode, body: parsed });
        });
      },
    );
    request.on('error', reject);
    request.write(data);
    request.end();
  });
}

function deniedCreate(pathName) {
  return {
    expectation: 'DENY',
    request: {
      auth: {
        uid: 'phase11-no-write-probe',
        token: {
          email: 'phase11-no-write-probe@cleanza.invalid',
          email_verified: true,
          role: 'customer',
          sub: 'phase11-no-write-probe',
        },
      },
      method: 'create',
      path: `/databases/(default)/documents/${pathName}`,
      resource: { data: { probe: true, jobId: 'phase11-no-write-probe' } },
    },
    pathEncoding: 'PLAIN',
    expressionReportLevel: 'VISITED',
  };
}

test('protected Firestore collections deny client creates without writes', async () => {
  const protectedPaths = [
    'finalDeliveries/phase11_no_write_probe',
    'jobEvidence/phase11_no_write_probe',
    'jobCorrections/phase11_no_write_probe',
    'jobIncidents/phase11_no_write_probe',
    'jobQualityReviews/phase11_no_write_probe',
    'contractChangeOrders/phase11_no_write_probe',
    'maintenanceOccurrences/phase11_no_write_probe',
    'pestControlVerifications/phase11_no_write_probe',
    'pestApplicationReports/phase11_no_write_probe',
    'maintenanceVisitReports/phase11_no_write_probe',
    'maintenancePlanLocks/phase11_no_write_probe',
  ];
  const token = await cliBearer();
  const response = await postJson(
    `https://firebaserules.googleapis.com/v1/projects/${PROJECT}:test`,
    {
      source: {
        files: [
          {
            name: 'firestore.rules',
            content: fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8'),
          },
        ],
      },
      testSuite: { testCases: protectedPaths.map(deniedCreate) },
    },
    token,
  );

  assert.equal(
    response.status,
    200,
    `Rules simulation API failed: ${JSON.stringify(response.body)}`,
  );
  const errors = (response.body.issues || []).filter(
    (issue) => issue.severity === 'ERROR',
  );
  assert.deepEqual(errors, []);
  assert.equal(response.body.testResults?.length, protectedPaths.length);
  response.body.testResults.forEach((result, index) => {
    assert.equal(
      result.state,
      'SUCCESS',
      `${protectedPaths[index]} expected DENY: ${JSON.stringify(result)}`,
    );
  });
});

