/**
 * Phase 11 — full regression + pre-iyzico exit gate orchestrator.
 * Runs existing phase live runners + automated suites; writes aggregate report.
 * Run: node tool/phase11_e2e/live_phase11_exit_gate.js
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(ROOT, '.tool-results/phase11-live');
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';

function runStep(name, cmd, args, opts = {}) {
  const started = Date.now();
  const r = spawnSync(cmd, args, {
    cwd: opts.cwd || ROOT,
    env: { ...process.env, CLEANZA_SUPERTEST_PASSWORD: PASSWORD, ...opts.env },
    encoding: 'utf8',
    shell: true,
    timeout: opts.timeoutMs || 600000,
  });
  const out = (r.stdout || '') + (r.stderr || '');
  return {
    name,
    cmd: [cmd, ...args].join(' '),
    exitCode: r.status ?? 1,
    pass: r.status === 0,
    ms: Date.now() - started,
    tail: out.slice(-1200),
  };
}

function loadPrepEnv() {
  const prepPath = path.join(OUT, 'prep-env.json');
  if (!fs.existsSync(prepPath)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(prepPath, 'utf8'));
    const env = {};
    for (const key of [
      'CLEANZA_DISCOVERY_JOB_ID',
      'CLEANZA_DISCOVERY_OPERATOR_EMAIL',
      'CLEANZA_PHASE06_PARENT_JOB_ID',
      'CLEANZA_PHASE06_ACTIVE_CHILD_ID',
      'CLEANZA_PHASE07_TEAM_PROJECT_ID',
      'CLEANZA_PHASE07_MILESTONE_ID',
      'CLEANZA_PHASE07_WORK_PACKAGE_ID',
    ]) {
      if (parsed[key]) env[key] = parsed[key];
    }
    return env;
  } catch (_) {
    return {};
  }
}

function scanPaymentProviders() {
  const patterns = [
    /paytr\.com/i,
    /api\.iyzipay/i,
    /IYZICO_API_KEY/i,
    /sk_live/i,
  ];
  const ignore = /test|\.md$|iyzico_client|iyzico_config|payment_functions/i;
  const roots = [
    path.join(ROOT, 'lib'),
    path.join(ROOT, 'functions', 'src'),
    path.join(ROOT, 'tool'),
  ];
  const hits = [];
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === '.dart_tool') continue;
        walk(full);
        continue;
      }
      if (!/\.(dart|ts|js)$/.test(entry.name)) continue;
      if (ignore.test(full.replace(/\\/g, '/'))) continue;
      const text = fs.readFileSync(full, 'utf8');
      const lines = text.split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (patterns.some((p) => p.test(line))) {
          hits.push(`${full}:${idx + 1}`);
        }
      });
    }
  }
  for (const root of roots) walk(root);
  return hits.slice(0, 20);
}

function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    phase: 11,
    writtenAt: new Date().toISOString(),
    head: spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' })
      .stdout.trim(),
    branch: spawnSync('git', ['branch', '--show-current'], {
      cwd: ROOT,
      encoding: 'utf8',
    }).stdout.trim(),
    steps: [],
    live: {},
    p0: [],
    p1: [],
  };

  const steps = [
    ['git_diff_check', 'git', ['diff', '--check']],
    ['flutter_analyze', 'flutter', ['analyze'], { timeoutMs: 900000 }],
    ['functions_test', 'npm', ['test'], { cwd: path.join(ROOT, 'functions') }],
    [
      'firestore_rules_probes',
      'node',
      [
        '--test',
        'tool/phase10_e2e/rules_phase10_probe.js',
        'tool/phase09_e2e/rules_phase09_probe.js',
      ],
    ],
    [
      'flutter_focused_phase11',
      'flutter',
      [
        'test',
        'test/unit/phase10_widget_navigation_test.dart',
        'test/unit/phase10_closure_test.dart',
        'test/unit/storage_rules_contract_test.dart',
        'test/unit/phase09_regulated_current_action_test.dart',
        'test/unit/canonical_role_registry_test.dart',
        'test/unit/super_test_login_and_navigation_test.dart',
        'test/unit/contract_engine_test.dart',
        'test/unit/provider_offer_eligibility_test.dart',
      ],
      { timeoutMs: 300000 },
    ],
    ['flutter_full', 'flutter', ['test'], { timeoutMs: 900000 }],
    ['functions_build', 'npm', ['run', 'build'], { cwd: path.join(ROOT, 'functions') }],
    ['web_build', 'flutter', ['build', 'web', '--release'], { timeoutMs: 900000 }],
  ];

  for (const [name, cmd, args, opts] of steps) {
    const s = runStep(name, cmd, args, opts || {});
    report.steps.push(s);
    if (!s.pass && name !== 'flutter_analyze') {
      report.p0.push('automated:' + name);
    }
  }

  const prep = runStep(
    'prep_live_context',
    'node',
    ['tool/phase11_e2e/prep_live_context.js'],
    { timeoutMs: 900000 },
  );
  report.steps.push(prep);
  if (!prep.pass) report.p1.push('live:prep_live_context_partial');

  const prepEnv = loadPrepEnv();
  report.prepEnv = prepEnv;

  const liveRuns = [
    ['LIVE1_discovery_travel', 'node', ['tool/phase04_e2e/live_travel_backend.js']],
    ['LIVE1_discovery_report', 'node', ['tool/phase04_e2e/live_report_decision.js']],
    ['LIVE2_direct_service', 'node', ['tool/phase10_e2e/live_s2_only.js']],
    ['LIVE3_two_package', 'node', ['tool/phase06_e2e/live_package_backend.js']],
    ['LIVE4_team_correction', 'node', ['tool/phase10_e2e/live_s3_team_quality.js']],
    ['LIVE5_corporate', 'node', ['tool/phase08_e2e/live_22_gate.js']],
    ['LIVE6_regulated', 'node', ['tool/phase10_e2e/live_s7_regulated.js']],
    [
      'LIVE7_change_order_incident',
      'node',
      ['tool/phase10_e2e/live_phase10_exit_gate.js'],
    ],
    [
      'LIVE8_security_rules',
      'node',
      [
        '--test',
        'tool/phase10_e2e/rules_phase10_probe.js',
        'tool/phase09_e2e/rules_phase09_probe.js',
      ],
    ],
  ];

  for (const [key, cmd, args] of liveRuns) {
    const s = runStep(key, cmd, args, { timeoutMs: 900000, env: prepEnv });
    report.live[key] = s;
    if (!s.pass) report.p0.push('live:' + key);
  }

  const hits = scanPaymentProviders();
  const scan = {
    name: 'secret_provider_scan',
    pass: hits.length === 0,
    hits,
    ms: 0,
  };
  report.steps.push(scan);
  report.paymentIsolation = scan.pass ? 'PASS' : 'FAIL';
  if (!scan.pass) report.p1.push('secret_provider_scan_hits');

  report.p0 = [...new Set(report.p0)];
  report.p1 = [...new Set(report.p1)];
  report.pass =
    report.p0.length === 0 &&
    report.p1.length === 0 &&
    Object.values(report.live).every((x) => x.pass);
  report.preIyzicoExitGate = report.pass ? 'PASS' : 'FAIL';
  report.phase12MayStart = report.pass ? 'YES' : 'NO';

  fs.writeFileSync(
    path.join(OUT, 'live-phase11-exit-gate.json'),
    JSON.stringify(report, null, 2),
  );
  console.log(
    JSON.stringify(
      {
        pass: report.pass,
        preIyzicoExitGate: report.preIyzicoExitGate,
        p0: report.p0,
        p1: report.p1,
        live: Object.fromEntries(
          Object.entries(report.live).map(([k, v]) => [k, v.pass]),
        ),
      },
      null,
      2,
    ),
  );
  process.exit(report.pass ? 0 : 1);
}

main();
