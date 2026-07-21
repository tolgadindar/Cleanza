/** Read-only snapshot of the isolated Phase 11 Super Test user. */
const fs = require('fs');
const https = require('https');
const path = require('path');
const { PROJECT, auth } = require('./shared_bootstrap');

function getJson(url, headers) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, { headers }, (response) => {
      let raw = '';
      response.on('data', (chunk) => (raw += chunk));
      response.on('end', () => {
        if (response.statusCode !== 200) {
          reject(new Error(`HTTP ${response.statusCode}: ${raw.slice(0, 500)}`));
          return;
        }
        resolve(JSON.parse(raw));
      });
    });
    request.on('error', reject);
  });
}

function value(field) {
  if (!field) return null;
  for (const key of [
    'stringValue',
    'booleanValue',
    'integerValue',
    'doubleValue',
    'timestampValue',
  ]) {
    if (field[key] !== undefined) return field[key];
  }
  return field;
}

async function main() {
  const session = await auth();
  const document = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const fields = document.fields || {};
  const snapshot = {
    uid: session.uid,
    documentUpdateTime: document.updateTime,
    userType: value(fields.userType),
    updatedAt: value(fields.updatedAt),
    activeTestPersona: value(fields.activeTestPersona),
    activeWorkspace: value(fields.activeWorkspace),
    activeSuperTestRunId: value(fields.activeSuperTestRunId),
    isTestAccount: value(fields.isTestAccount),
    isSuperTestAccount: value(fields.isSuperTestAccount),
    isTestData: value(fields.isTestData),
    primaryCategory: value(fields.primaryCategory),
    productionMarker:
      value(fields.isProduction) ?? value(fields.environment) ?? null,
  };
  const outputName = process.argv[2];
  if (outputName) {
    const outputPath = path.resolve(
      __dirname,
      '../../.tool-results/phase11-live',
      outputName,
    );
    fs.writeFileSync(outputPath, JSON.stringify(snapshot, null, 2));
  }
  console.log(JSON.stringify(snapshot, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
