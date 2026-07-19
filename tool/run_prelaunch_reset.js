/**
 * Local admin runner for pre-launch transactional reset.
 * Uses Application Default Credentials / firebase login.
 *
 * Usage (from repo root):
 *   node tool/run_prelaunch_reset.js dry-run
 *   node tool/run_prelaunch_reset.js execute
 */
const fs = require('fs');
const path = require('path');

process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || 'cleanza-d4662';
process.env.GOOGLE_CLOUD_PROJECT =
  process.env.GOOGLE_CLOUD_PROJECT || 'cleanza-d4662';

const {
  runPrelaunchResetCore,
} = require('../functions/lib/test_accounts/reset_prelaunch_transactional');

async function main() {
  const mode = (process.argv[2] || 'dry-run').trim().toLowerCase();
  const dryRun = mode !== 'execute';
  const outDir = path.join(__dirname, '..', '.tool-results', 'reset');
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');

  console.log(
    JSON.stringify({
      mode: dryRun ? 'dry-run' : 'execute',
      project: process.env.GCLOUD_PROJECT,
      worktree: 'C:\\Cleanza\\cleanza_phase2_clean',
    }),
  );

  const result = await runPrelaunchResetCore({
    dryRun,
    actorUid: 'local-admin-script',
    actorEmail: 'local-script@cleanza.internal',
    idempotencyKey: `local-${stamp}`,
    mintFreshRun: !dryRun,
  });

  const outFile = path.join(
    outDir,
    `${dryRun ? 'dry-run' : 'execute'}-${stamp}.json`,
  );
  // Strip nothing secret; result has no tokens/private content by design.
  fs.writeFileSync(outFile, JSON.stringify(result, null, 2), 'utf8');
  fs.writeFileSync(
    path.join(outDir, dryRun ? 'latest-dry-run.json' : 'latest-execute.json'),
    JSON.stringify(result, null, 2),
    'utf8',
  );

  console.log(
    JSON.stringify(
      {
        ok: result.ok,
        dryRun: result.dryRun,
        summary: result.summary,
        preservedIdentity: result.preservedIdentity,
        blockedSampleCount: (result.blockedSamples || []).length,
        freshSuperTestRunId: result.freshSuperTestRunId
          ? 'SET'
          : null,
        outFile,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('PRELAUNCH_RESET_SCRIPT_FAILED', err && err.message ? err.message : err);
  process.exit(1);
});
