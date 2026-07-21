'use strict';

const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');
const {
  assertFreshLive4MemberTarget,
  freshLive4MemberEmail,
  freshLive4MemberFields,
} = require('./fresh_live4_member');

const PROJECT = 'cleanza-d4662';

function patchJson(url, body, headers) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const data = JSON.stringify(body);
    const request = https.request(
      {
        hostname: target.hostname,
        path: target.pathname + target.search,
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
          ...headers,
        },
      },
      (response) => {
        let raw = '';
        response.on('data', (chunk) => (raw += chunk));
        response.on('end', () => {
          if ((response.statusCode || 500) >= 400) {
            reject(new Error(raw.slice(0, 1200)));
          } else {
            resolve(JSON.parse(raw));
          }
        });
      },
    );
    request.on('error', reject);
    request.write(data);
    request.end();
  });
}

function firestoreValue(value) {
  if (typeof value === 'boolean') return { booleanValue: value };
  if (Array.isArray(value)) {
    return {
      arrayValue: { values: value.map((item) => ({ stringValue: item })) },
    };
  }
  return { stringValue: String(value) };
}

async function main() {
  const fixturePath = path.resolve(
    __dirname,
    '../../.tool-results/phase11-live/live4-fixture.json',
  );
  const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
  const testRunId = fixture.testRunId;
  const uid = fixture.activeMemberId;
  const email = fixture.activeMemberEmail;
  const fields = freshLive4MemberFields(testRunId);
  assertFreshLive4MemberTarget({ email, testRunId, fields });
  if (email !== freshLive4MemberEmail(testRunId) || !uid) {
    throw new Error('Fixture does not identify the fresh run-scoped member.');
  }

  const cli = JSON.parse(
    execFileSync('cmd.exe', [
      '/d',
      '/s',
      '/c',
      'firebase.cmd login:list --json',
    ], {
      encoding: 'utf8',
      windowsHide: true,
    }),
  );
  const refreshToken = cli.result?.[0]?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('Firebase CLI refresh token unavailable.');
  const firebaseAuth = require(path.join(
    process.env.APPDATA,
    'npm/node_modules/firebase-tools/lib/auth',
  ));
  const refreshed = await firebaseAuth.getAccessToken(refreshToken, []);
  const token = refreshed?.access_token;
  if (!token) throw new Error('Firebase CLI access token unavailable.');

  const payload = { uid, email, ...fields };
  const mask = Object.keys(payload)
    .map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`)
    .join('&');
  const result = await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${uid}?${mask}`,
    {
      fields: Object.fromEntries(
        Object.entries(payload).map(([key, value]) => [
          key,
          firestoreValue(value),
        ]),
      ),
    },
    { Authorization: `Bearer ${token}` },
  );
  const membershipFields = {
    userId: uid,
    providerId: uid,
    membershipStatus: 'active',
    qualificationStatus: 'approved',
    assignmentEligible: true,
    documentsApproved: true,
    trainingCompleted: true,
    isTestData: true,
    testRunId,
  };
  const membershipMask = Object.keys(membershipFields)
    .map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`)
    .join('&');
  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/teams/${fixture.teamId}/members/${uid}?${membershipMask}`,
    {
      fields: Object.fromEntries(
        Object.entries(membershipFields).map(([key, value]) => [
          key,
          firestoreValue(value),
        ]),
      ),
    },
    { Authorization: `Bearer ${token}` },
  );
  const teamFields = {
    memberIds: [fixture.customerUid, uid],
    isTestData: true,
    testRunId,
  };
  const teamMask = Object.keys(teamFields)
    .map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`)
    .join('&');
  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/teams/${fixture.teamId}?${teamMask}`,
    {
      fields: Object.fromEntries(
        Object.entries(teamFields).map(([key, value]) => [
          key,
          firestoreValue(value),
        ]),
      ),
    },
    { Authorization: `Bearer ${token}` },
  );
  console.log(
    JSON.stringify({
      uid,
      email,
      testRunId,
      updateTime: result.updateTime,
      isolated: true,
      approved: true,
      onboardingComplete: true,
    }),
  );
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
