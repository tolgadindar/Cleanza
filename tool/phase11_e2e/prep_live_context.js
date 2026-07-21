/**
 * Phase 11 — prepare live Super Test fixtures (discovery, step-by-step, team).
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const {
  bootstrapDiscoveryInProgress,
  bootstrapStepByStepReady,
} = require('./shared_bootstrap');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(ROOT, '.tool-results/phase11-live');

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const env = {
    writtenAt: new Date().toISOString(),
    discovery: null,
    stepByStep: null,
    team: null,
    errors: [],
  };

  try {
    const paid = await bootstrapDiscoveryInProgress({
      stopAt: 'discovery_paid_assigned',
    });
    env.discovery = paid;
    env.CLEANZA_DISCOVERY_JOB_ID = paid.jobId;
    env.CLEANZA_DISCOVERY_OPERATOR_EMAIL = paid.discoveryOperatorEmail;
  } catch (e) {
    env.errors.push('discovery:' + String(e.message || e).slice(0, 400));
  }

  try {
    const pkg = await bootstrapStepByStepReady();
    env.stepByStep = pkg;
    env.CLEANZA_PHASE06_PARENT_JOB_ID = pkg.parentJobId;
    if (pkg.activeChildId) {
      env.CLEANZA_PHASE06_ACTIVE_CHILD_ID = pkg.activeChildId;
    }
  } catch (e) {
    env.errors.push('step_by_step:' + String(e.message || e).slice(0, 400));
  }

  const teamRun = spawnSync(
    'node',
    ['tool/phase07_e2e/bootstrap_fresh_team_project.js'],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        CLEANZA_SUPERTEST_PASSWORD:
          process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!',
      },
      encoding: 'utf8',
      timeout: 900000,
    },
  );
  env.team = {
    exitCode: teamRun.status,
    stdoutTail: (teamRun.stdout || '').slice(-2000),
    stderrTail: (teamRun.stderr || '').slice(-800),
  };
  try {
    const teamJson = JSON.parse(
      fs.readFileSync(
        path.join(ROOT, '.tool-results/phase07-live/steps-11-13-fresh-team.json'),
        'utf8',
      ),
    );
    env.team.evidence = {
      parentJobId: teamJson.parentJobId,
      teamProjectId: teamJson.teamProjectId,
      packageId: teamJson.packageId,
      milestoneId: teamJson.milestoneId,
      workPackageId: teamJson.workPackageId,
      result: teamJson.result,
    };
    if (teamJson.teamProjectId) {
      env.CLEANZA_PHASE07_TEAM_PROJECT_ID = teamJson.teamProjectId;
    }
    if (teamJson.milestoneId) {
      env.CLEANZA_PHASE07_MILESTONE_ID = teamJson.milestoneId;
    }
    if (teamJson.workPackageId) {
      env.CLEANZA_PHASE07_WORK_PACKAGE_ID = teamJson.workPackageId;
    }
  } catch (e) {
    env.errors.push('team_parse:' + String(e.message || e).slice(0, 200));
  }

  env.pass =
    env.discovery &&
    env.stepByStep &&
    env.stepByStep.activeChildId &&
    env.errors.length === 0;

  fs.writeFileSync(path.join(OUT, 'prep-env.json'), JSON.stringify(env, null, 2));
  console.log(
    JSON.stringify(
      {
        pass: env.pass,
        errors: env.errors,
        CLEANZA_DISCOVERY_JOB_ID: env.CLEANZA_DISCOVERY_JOB_ID,
        CLEANZA_PHASE06_PARENT_JOB_ID: env.CLEANZA_PHASE06_PARENT_JOB_ID,
        CLEANZA_PHASE07_TEAM_PROJECT_ID: env.CLEANZA_PHASE07_TEAM_PROJECT_ID,
        CLEANZA_PHASE07_WORK_PACKAGE_ID: env.CLEANZA_PHASE07_WORK_PACKAGE_ID,
      },
      null,
      2,
    ),
  );
  process.exit(env.pass ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
