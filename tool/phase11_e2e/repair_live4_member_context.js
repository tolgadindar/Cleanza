/** Repair only the isolated LIVE4 member's canonical test profile. */
const https = require('https');
const { auth, call, PROJECT } = require('./shared_bootstrap');

function patch(url, body, token) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const request = https.request(
      url,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
      },
      (response) => {
        let raw = '';
        response.on('data', (chunk) => (raw += chunk));
        response.on('end', () => {
          if (response.statusCode >= 400) {
            reject(new Error(`HTTP ${response.statusCode}: ${raw.slice(0, 800)}`));
            return;
          }
          resolve(raw);
        });
      },
    );
    request.on('error', reject);
    request.write(payload);
    request.end();
  });
}

async function main() {
  const testRunId = process.env.CLEANZA_TEST_RUN_ID;
  const targetUid = process.env.CLEANZA_TARGET_UID;
  if (!testRunId) throw new Error('CLEANZA_TEST_RUN_ID is required');
  if (!targetUid) throw new Error('CLEANZA_TARGET_UID is required');
  const session = await auth();
  const categoryRepair = await call(session, 'repairSuperTestPrimaryCategory', {
    targetUid,
    expectedActiveSuperTestRunId: testRunId,
    dryRun: false,
  });
  const mask = [
    'userType',
    'activeWorkspace',
    'interviewCompleted',
    'profileCompleted',
    'updatedAt',
  ]
    .map((field) => `updateMask.fieldPaths=${field}`)
    .join('&');
  if (session.uid !== targetUid) {
    console.log(JSON.stringify({ targetUid, categoryRepair, testRunId }, null, 2));
    return;
  }
  await patch(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${targetUid}?${mask}`,
    {
      fields: {
        userType: { stringValue: 'provider' },
        activeWorkspace: { stringValue: 'team_member' },
        interviewCompleted: { booleanValue: true },
        profileCompleted: { booleanValue: true },
        updatedAt: { timestampValue: new Date().toISOString() },
      },
    },
    session.token,
  );
  console.log(JSON.stringify({ uid: targetUid, categoryRepair, testRunId }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
