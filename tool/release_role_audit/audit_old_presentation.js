/**
 * Audit invalid provider-corporate presentation (119 slides).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '../../.tool-results');
const MANIFEST = path.join(ROOT, 'provider-corporate-presentation/manifest.json');
const SHOTS = path.join(ROOT, 'provider-corporate-presentation/screenshots');
const DEMO = path.join(ROOT, 'full-role-demo/screenshots');
const OUT = path.join(ROOT, 'release-role-audit/INVALID_OLD_PRESENTATION.md');

function fileHash(p) {
  try {
    return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  } catch (_) {
    return null;
  }
}

function isCustomerShot(rel) {
  return /customer[\\/]|customer--|customer-home|price-research|job-create|account-settings/i.test(rel || '');
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const steps = manifest.steps || [];

  const hashToSlides = new Map();
  for (const s of steps) {
    const shotPath = path.join(ROOT, 'provider-corporate-presentation', s.screenshot);
    const h = fileHash(shotPath);
    if (!h) continue;
    if (!hashToSlides.has(h)) hashToSlides.set(h, []);
    hashToSlides.get(h).push(s);
  }

  let falsePass = 0;
  let reused = 0;
  let wrongRole = 0;
  let inaccessibleRoute = 0;
  let missingUi = 0;
  let missingSandbox = 0;
  const details = [];

  for (const s of steps) {
    const shotPath = path.join(ROOT, 'provider-corporate-presentation', s.screenshot);
    const exists = fs.existsSync(shotPath);
    const size = exists ? fs.statSync(shotPath).size : 0;
    const h = fileHash(shotPath);
    const dupes = h ? (hashToSlides.get(h) || []).filter((x) => x.screenTitle !== s.screenTitle) : [];
    const captureMode = s.captureMode || '';
    const actual = s.actualBehavior || '';
    const defects = (s.defects || []).join(' ');

    const isFalsePass =
      s.result === 'PASS' &&
      (captureMode.includes('demo') ||
        captureMode.includes('anchor') ||
        captureMode.includes('reuse') ||
        captureMode.includes('assembled') ||
        captureMode.includes('prior') ||
        actual.includes('Sandbox screenshot') ||
        defects.includes('Unique screen capture unavailable') ||
        defects.includes('Reused') ||
        dupes.length > 0 ||
        size < 15000);

    const isReused = dupes.length > 0 || captureMode.includes('demo') || captureMode.includes('reuse');
    const isWrongRole =
      isCustomerShot(s.screenshot) ||
      isCustomerShot(captureMode) ||
      (s.roleKey !== 'corporate-customer' && /customer[\\/]/i.test(s.screenshot));
    const isInaccessible = s.result === 'BLOCKED' || captureMode.includes('blocked');
    const isMissingUi = !exists || size < 15000;
    const isMissingSandbox =
      isInaccessible ||
      actual.includes('capture unavailable') ||
      actual.includes('Navigation failed') ||
      captureMode.includes('blocked');

    if (s.result === 'PASS') {
      if (isFalsePass) falsePass += 1;
    }
    if (isReused) reused += 1;
    if (isWrongRole) wrongRole += 1;
    if (isInaccessible) inaccessibleRoute += 1;
    if (isMissingUi) missingUi += 1;
    if (isMissingSandbox) missingSandbox += 1;

    if (isFalsePass || isWrongRole || (s.result === 'PASS' && isReused)) {
      details.push(
        `- **${s.role}** step ${s.roleStep} *${s.screenTitle}*: result=${s.result}, mode=${captureMode}, file=${s.screenshot}`,
      );
    }
  }

  const lines = [
    '# Invalid Old Presentation Audit',
    '',
    `Audited: \`.tool-results/provider-corporate-presentation/index.html\``,
    `Generated: ${new Date().toISOString()}`,
    `Total slides: ${steps.length}`,
    '',
    '## Verdict',
    '',
    '**INVALID — not acceptance evidence.** Reused screenshots, false PASS labels, wrong-role captures, and blocked workflows invalidate the deck.',
    '',
    '## Counts',
    '',
    `| Metric | Count |`,
    `|--------|------:|`,
    `| False PASS | ${falsePass} |`,
    `| Reused screenshot (same hash or demo archive) | ${reused} |`,
    `| Wrong-role screenshot (e.g. customer shown as provider) | ${wrongRole} |`,
    `| Inaccessible route / BLOCKED capture | ${inaccessibleRoute} |`,
    `| Missing/blank UI screenshot | ${missingUi} |`,
    `| Missing sandbox state / capture failure | ${missingSandbox} |`,
    '',
    '## Rules applied',
    '',
    '- Customer home is not evidence for provider/team/corporate screens.',
    '- “Sandbox screenshot for X” is not evidence.',
    '- PASS requires the actual named screen opened with unique capture.',
    '- Reused screenshots cannot be PASS.',
    '- Missing data → BLOCKED; missing UI → FAIL/ISSUE.',
    '',
    '## Sample invalid PASS / reuse entries',
    '',
    ...details.slice(0, 80),
    '',
    details.length > 80 ? `… and ${details.length - 80} more.` : '',
  ];

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, lines.filter(Boolean).join('\n'));
  console.log(
    JSON.stringify(
      {
        falsePass,
        reused,
        wrongRole,
        inaccessibleRoute,
        missingUi,
        missingSandbox,
        out: OUT,
      },
      null,
      2,
    ),
  );
}

main();
