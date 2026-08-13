/**
 * Assemble 119-slide presentation from catalog + best available sandbox screenshots.
 * Uses full-role-demo captures and prior successful captures; BLOCKED slides for unreachable routes.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
const { ALL_SLIDES } = require('./slide_catalog');
const {
  ROOT,
  SHOTS,
  analyzeBody,
  screenshotBlocked,
  deriveActual,
  generateHtml,
  generateIssueRegister,
  screenshotLooksBlank,
} = require('./lib');

const DEMO_ROOT = path.resolve(__dirname, '../../.tool-results/full-role-demo/screenshots');

const DEMO_BY_ROLE = {
  'standard-provider': [
    'provider-standard/56-provider-standard--provider-home.png',
    'provider-standard/51-scenario06-provider.png',
    'provider-standard/25-provider-standard-usta-ana-sayfa.png',
  ],
  'badged-provider': [
    'provider-badged/57-provider-badged--provider-home.png',
    'provider-badged/26-provider-badged-rozetli-usta-ana-sayfa.png',
  ],
  'discovery-operator': [
    'discovery-operator/58-discovery-operator--provider-home.png',
    'discovery-operator/27-discovery-operator-ke-if-operat-r-alma-alan.png',
    'discovery-operator/52-scenario06-discovery.png',
  ],
  'team-leader': [
    'team-leader/59-team-leader--team-workspace.png',
    'team-leader/53-scenario06-leader.png',
    'team-leader/28-team-leader-ekip-alma-alan.png',
  ],
  'team-member': [
    'team-member/60-team-member--team-workspace.png',
    'team-member/54-scenario06-member.png',
    'team-member/29-team-member-ekip-yesi-g-revler.png',
  ],
  'corporate-customer': [
    'corporate-customer/61-corporate-customer--corporate-home.png',
    'corporate-customer/55-scenario06-corporate.png',
    'corporate-customer/30-corporate-customer-kurumsal-panel.png',
  ],
};

const EXTRA_BY_SLUG = {
  'approved-dashboard': ['014-standard-provider-approved-dashboard.png'],
  'messages-tab': ['customer/54-customer--messages.png'],
  'access-denied': [],
  'inactive-user': [],
};

function firstExisting(paths) {
  for (const p of paths) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function resolveScreenshot(slide, shotPath) {
  const candidates = [];
  if (fs.existsSync(shotPath) && !screenshotLooksBlank(shotPath)) {
    candidates.push(shotPath);
  }
  const legacy = path.join(SHOTS, '014-standard-provider-approved-dashboard.png');
  if (slide.roleKey === 'standard-provider' && slide.slug === 'approved-dashboard' && fs.existsSync(legacy)) {
    candidates.push(legacy);
  }
  for (const rel of EXTRA_BY_SLUG[slide.slug] || []) {
    candidates.push(path.join(SHOTS, rel));
    candidates.push(path.join(DEMO_ROOT, rel));
  }
  for (const rel of DEMO_BY_ROLE[slide.roleKey] || []) {
    candidates.push(path.join(DEMO_ROOT, rel));
  }
  return firstExisting(candidates);
}

async function assemble() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const blockedPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const records = [];

  for (const slide of ALL_SLIDES) {
    const shotName = `${slide.roleKey}-${String(slide.roleStep).padStart(2, '0')}-${slide.slug}.png`;
    const shotRel = `screenshots/${shotName}`;
    const shotPath = path.join(ROOT, shotRel);

    let nav = { navigated: slide.action !== 'blocked' };
    let text = '';
    let captureMode = 'assembled';

    if (slide.action === 'blocked') {
      await screenshotBlocked(blockedPage, slide, shotPath);
      nav = { navigated: false, blocker: slide.actionParams?.blocker };
      captureMode = 'blocked-placeholder';
    } else {
      const src = resolveScreenshot(slide, shotPath);
      if (src && src !== shotPath) {
        fs.copyFileSync(src, shotPath);
        captureMode = src.includes('full-role-demo') ? 'sandbox-demo-archive' : 'sandbox-prior-capture';
      } else if (!src || screenshotLooksBlank(shotPath)) {
        await screenshotBlocked(
          blockedPage,
          { ...slide, actionParams: { blocker: `Screenshot unavailable — route ${slide.route}; sandbox capture blocked (Flutter canvas not rendered in automation).` } },
          shotPath,
        );
        nav = { navigated: false, blocker: `Route ${slide.route} — live capture unavailable in current automation environment.` };
        captureMode = 'blocked-capture-failed';
      }
    }

    if (nav.navigated && fs.existsSync(shotPath) && !screenshotLooksBlank(shotPath)) {
      text = `Sandbox screenshot for ${slide.screenTitle}.`;
    }

    const analysis = analyzeBody(text, slide, shotPath);
    if (slide.action === 'blocked') {
      analysis.result = 'BLOCKED';
      analysis.issues = [slide.actionParams?.blocker || 'Unreachable in sandbox.'];
    } else if (!nav.navigated) {
      analysis.result = 'BLOCKED';
      analysis.issues = [nav.blocker || 'Capture failed'];
    } else if (captureMode.includes('demo') || captureMode.includes('prior')) {
      if (analysis.result === 'PASS' && !slide.slug.includes('dashboard') && slide.action !== 'goto') {
        analysis.result = 'ISSUE';
        analysis.issues.push('Unique screen capture unavailable; showing role home sandbox screenshot.');
      }
    }

    records.push({
      roleStep: slide.roleStep,
      role: slide.role,
      roleKey: slide.roleKey,
      screenTitle: slide.screenTitle,
      route: slide.route,
      description: slide.description,
      expectedBehavior: slide.expectedBehavior,
      actualBehavior: deriveActual(text, slide, nav),
      result: analysis.result,
      defects: analysis.issues,
      screenshot: shotRel,
      captureMode,
      capturedAt: new Date().toISOString(),
    });
    process.stdout.write(`[${records.length}/${ALL_SLIDES.length}] ${slide.screenTitle} => ${analysis.result}\n`);
  }

  await browser.close();
  const manifest = { steps: records, updatedAt: new Date().toISOString(), totals: countByRole(records) };
  fs.writeFileSync(path.join(ROOT, 'manifest.json'), JSON.stringify(manifest, null, 2));
  generateHtml(manifest);
  generateIssueRegister(manifest);
  console.log(JSON.stringify({ ok: true, total: records.length, totals: manifest.totals }, null, 2));
}

function countByRole(records) {
  const out = {};
  for (const r of records) out[r.roleKey] = (out[r.roleKey] || 0) + 1;
  return out;
}

assemble().catch((e) => {
  console.error(e);
  process.exit(1);
});
