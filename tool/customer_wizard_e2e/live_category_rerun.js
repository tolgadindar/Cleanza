/**
 * Re-run failed categories from a prior 12-category acceptance run.
 * Usage: node tool/customer_wizard_e2e/live_category_rerun.js 8 9 10 11
 */
const fs = require('fs');
const path = require('path');

const live = require('./live_12_category_acceptance.js');

async function main() {
  const indices = process.argv.slice(2).map((n) => Number(n));
  if (!indices.length) {
    console.error('Provide category indices (0-based), e.g. 8 9 10 11');
    process.exit(1);
  }
  const OUT = path.resolve(__dirname, '../../.tool-results/customer-wizard-live-acceptance');
  const priorPath = path.join(OUT, 'live-12-category-results.json');
  const prior = fs.existsSync(priorPath)
    ? JSON.parse(fs.readFileSync(priorPath, 'utf8'))
    : { results: [], testRunId: null };

  const { auth } = require('../phase11_e2e/shared_bootstrap');
  const {
    ensureSandboxMarketLocation,
    resetCreateJobRateLimit,
  } = require('./sandbox_fixtures');

  const session = await auth();
  const testRunId = prior.testRunId || `wizard_live_${Date.now()}`;
  await ensureSandboxMarketLocation(testRunId);
  const rateAudit = await resetCreateJobRateLimit(session.uid);
  console.log('RATE_LIMIT_RESET', JSON.stringify(rateAudit));
  await new Promise((r) => setTimeout(r, 5000));

  const CATEGORIES = live.CATEGORIES;
  const readUser = live.readUser;
  const runCategory = live.runCategory;

  const rerun = [];
  for (const i of indices) {
    const cat = CATEGORIES[i];
    if (!cat) continue;
    const row = await runCategory(session, cat, testRunId);
    rerun.push({ index: i, ...row });
    console.log(JSON.stringify(row));
    await new Promise((r) => setTimeout(r, 8000));
  }

  const merged = [...(prior.results || [])];
  for (const row of rerun) {
    merged[row.index] = row;
  }
  const summary = {
    ...prior,
    rerunAt: new Date().toISOString(),
    rerunIndices: indices,
    categoryCount: CATEGORIES.length,
    passed: merged.filter((r) => r && r.pass).length,
    failed: merged.filter((r) => r && !r.pass).length,
    results: merged,
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(priorPath, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ passed: summary.passed, failed: summary.failed }));
  process.exit(summary.failed > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
