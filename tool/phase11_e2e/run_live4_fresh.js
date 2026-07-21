/**
 * Phase 11 — Fresh team bootstrap + LIVE4 (S3 team quality / correction).
 * Usage:
 *   $env:CLEANZA_SUPERTEST_PASSWORD='CleanzaTest123!'
 *   $env:CLEANZA_PHASE11_FRESH_RUN='1'
 *   $env:CLEANZA_PHASE11_LIVE4='1'
 *   node tool/phase11_e2e/run_live4_fresh.js
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '../..');
const fixturePath = path.join(root, '.tool-results/phase11-live/live4-fixture.json');
const outDir = path.join(root, '.tool-results/phase11-live');

function runNode(rel, extraEnv = {}) {
  const env = {
    ...process.env,
    CLEANZA_PHASE11_FRESH_RUN: '1',
    CLEANZA_PHASE11_LIVE4: '1',
    ...extraEnv,
  };
  const r = spawnSync('node', [path.join(root, rel)], {
    cwd: root,
    env,
    encoding: 'utf8',
    stdio: 'inherit',
  });
  return r.status ?? 1;
}

fs.mkdirSync(outDir, { recursive: true });
const startedAt = new Date().toISOString();

console.log('=== Phase 11 LIVE4: fresh team bootstrap ===');
const bootStatus = runNode('tool/phase07_e2e/bootstrap_fresh_team_project.js');
if (bootStatus !== 0) {
  console.error('Bootstrap FAIL exit', bootStatus);
  process.exit(bootStatus);
}

let fixture = {};
try {
  fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
} catch (e) {
  console.error('Missing fixture after bootstrap', e.message || e);
  process.exit(2);
}

console.log('=== Phase 11 LIVE4: S3 team quality ===');
const liveEnv = {
  CLEANZA_TEAM_PROJECT_ID: fixture.teamProjectId,
  CLEANZA_PHASE07_TEAM_PROJECT_ID: fixture.teamProjectId,
  CLEANZA_MILESTONE_ID: fixture.milestoneId,
  CLEANZA_PHASE07_MILESTONE_ID: fixture.milestoneId,
  CLEANZA_WORK_PACKAGE_ID: fixture.workPackageId,
  CLEANZA_PHASE07_WORK_PACKAGE_ID: fixture.workPackageId,
  CLEANZA_TEAM_MEMBER_UID: fixture.activeMemberId,
  CLEANZA_TEAM_MEMBER_EMAIL: fixture.activeMemberEmail,
  CLEANZA_TEST_RUN_ID: fixture.testRunId,
  CLEANZA_PHASE07_TEAM_ID: fixture.teamId,
};
const liveStatus = runNode('tool/phase10_e2e/live_s3_team_quality.js', liveEnv);

const summary = {
  startedAt,
  finishedAt: new Date().toISOString(),
  bootstrap: bootStatus === 0 ? 'PASS' : 'FAIL',
  live4: liveStatus === 0 ? 'PASS' : 'FAIL',
  fixture,
  liveEnv,
};
fs.writeFileSync(
  path.join(outDir, 'live4-run-summary.json'),
  JSON.stringify(summary, null, 2),
);
console.log(JSON.stringify(summary, null, 2));
process.exit(liveStatus);
