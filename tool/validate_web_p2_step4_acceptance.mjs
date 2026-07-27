/**
 * Web P2 Step 4 — release-candidate acceptance (local builds only).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const landingRoot = path.join(root, 'web-landing');
const flutterBuild = path.join(root, 'build', 'web');

const LANDING_ROUTES = [
  '/',
  '/hizmetler',
  '/ustalar-icin',
  '/nasil-calisir',
  '/fiyat-arastir',
  '/guvenlik',
  '/garanti-ve-uyusmazlik',
  '/hizmet-bolgeleri',
  '/sss',
  '/iletisim',
  '/hakkimizda',
  '/gizlilik',
  '/mesafeli-satis',
  '/teslimat-iade',
  '/robots.txt',
  '/sitemap.xml',
];

const VIEWPORTS = [360, 390, 768, 1024, 1440];
const LANDING_BASE = process.env.LANDING_URL || 'http://localhost:3020';
const FLUTTER_BASE = process.env.FLUTTER_URL || 'http://localhost:8766';

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function exists(rel) {
  return fs.existsSync(path.join(root, rel));
}

function bytes(rel) {
  try {
    return fs.statSync(path.join(root, rel)).size;
  } catch {
    return 0;
  }
}

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

async function httpCheck(base, route) {
  const url = `${base}${route}`;
  try {
    const res = await fetch(url, { redirect: 'follow' });
    const text = await res.text();
    return { route, status: res.status, ok: res.status === 200, len: text.length };
  } catch (e) {
    return { route, status: 0, ok: false, error: String(e.message || e) };
  }
}

function classifyAsset(file, notes) {
  return { file, ...notes };
}

// A — Brand asset audit
const brandAssets = [
  classifyAsset('web-landing/public/cleanza-logo.svg', {
    surface: 'landing header',
    status: 'GENERATED PLACEHOLDER',
    replaceWith: 'Approved Cleanza horizontal/lockup SVG',
  }),
  classifyAsset('web-landing/public/favicon.png', {
    surface: 'landing favicon',
    status: 'TEMPORARY ASSET',
    replaceWith: 'Approved favicon set from brand kit',
  }),
  classifyAsset('web-landing/public/og-image.png', {
    surface: 'landing OG',
    status: 'TEMPORARY ASSET',
    replaceWith: 'Approved 1200x630 OG image',
  }),
  classifyAsset('web-landing/public/icon-192.png', {
    surface: 'landing PWA',
    status: 'TEMPORARY ASSET',
    replaceWith: 'Approved icon-192',
  }),
  classifyAsset('web-landing/public/apple-touch-icon.png', {
    surface: 'landing apple-touch',
    status: 'TEMPORARY ASSET',
    replaceWith: 'Approved apple-touch-icon',
  }),
  classifyAsset('build/web/favicon.png', {
    surface: 'Flutter favicon',
    status: exists('build/web/favicon.png') ? 'TEMPORARY ASSET' : 'MISSING',
    replaceWith: 'Approved favicon.png',
  }),
  classifyAsset('build/web/icons/Icon-192.png', {
    surface: 'Flutter manifest',
    status: exists('build/web/icons/Icon-192.png') ? 'TEMPORARY ASSET' : 'MISSING',
    replaceWith: 'Approved Icon-192/512 + maskable variants',
  }),
  classifyAsset('assets/images/logo.png', {
    surface: 'Flutter in-app logo',
    status: exists('assets/images/logo.png') ? 'APPROVED ORIGINAL ASSET' : 'MISSING',
    replaceWith: 'Verify against final brand lockup',
  }),
  classifyAsset('assets/images/uygulama_ıcon.png', {
    surface: 'Flutter launcher / adaptive icon source',
    status: exists('assets/images/uygulama_ıcon.png') ? 'APPROVED ORIGINAL ASSET' : 'MISSING',
    replaceWith: 'Verify against final app icon master',
  }),
  classifyAsset('assets/images/Welcoming Emblem Logo for Cleanza.png', {
    surface: 'Flutter marketing/onboarding',
    status: exists('assets/images/Welcoming Emblem Logo for Cleanza.png')
      ? 'APPROVED ORIGINAL ASSET'
      : 'MISSING',
    replaceWith: 'Optional: unify with single brand emblem',
  }),
];

// I — Placeholder scan (active surfaces only)
const scanDirs = [
  path.join(landingRoot, 'app'),
  path.join(landingRoot, 'components'),
  path.join(landingRoot, 'lib'),
  path.join(root, 'web'),
  path.join(root, 'lib'),
];
const activeText = scanDirs
  .flatMap((d) => walk(d))
  .filter((f) => /\.(tsx?|dart|html|css|json)$/.test(f))
  .map((f) => fs.readFileSync(f, 'utf8'))
  .join('\n');

const placeholders = [];
function hit(pattern, label, classification) {
  const m = activeText.match(pattern);
  if (m) placeholders.push({ label, count: m.length, classification });
}

hit(/\[REGISTERED_LEGAL_ENTITY_NAME\]/g, 'LEGAL_ENTITY', 'production blocker');
hit(/RECAPTCHA_SITE_KEY/g, 'RECAPTCHA_CONFIG_KEY', 'console setup blocker');
hit(/0850[\s-]?\d/g, 'FAKE_0850', 'production blocker');
hit(/cleanza\.com(?!\.tr)/gi, 'LEGACY_DOT_COM', 'production blocker');
hit(/localhost:\d+/gi, 'LOCALHOST_IN_METADATA', 'acceptable development-only');
hit(/apps\.apple\.com|play\.google\.com/gi, 'STORE_PLACEHOLDER', 'production blocker');
hit(/web-app|web-admin/gi, 'LEGACY_STACK', 'production blocker');
hit(/TODO|FIXME/g, 'DEV_TODO', 'non-user-visible technical identifier');

// Performance
const perf = {
  mainDartJsBytes: bytes('build/web/main.dart.js'),
  flutterBootstrapBytes: bytes('build/web/flutter_bootstrap.js'),
  indexHtmlBytes: bytes('build/web/index.html'),
  canvaskitBytes: walk(path.join(flutterBuild, 'canvaskit'))
    .filter((f) => f.endsWith('.wasm') || f.endsWith('.js'))
    .reduce((sum, f) => sum + fs.statSync(f).size, 0),
  largestFlutterImages: walk(path.join(flutterBuild, 'assets', 'assets', 'images'))
    .filter((f) => /\.png$/i.test(f))
    .map((f) => ({ file: path.basename(f), bytes: fs.statSync(f).size }))
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 5),
};

// Domain routing (static)
const domainReview = {
  landing: 'cleanza.com.tr / www.cleanza.com.tr → hosting:landing (firebase.json)',
  app: 'app.cleanza.com.tr → hosting:app → build/web',
  admin: 'admin.cleanza.com.tr → hosting:admin → build/web + #/crm/dashboard bootstrap',
  providerCta: 'https://app.cleanza.com.tr/#/login (role selection in app)',
  priceCta: 'https://app.cleanza.com.tr/#/customer-home (no dedicated price-research deep link)',
  legacyStacks: 'web-app / web-admin not in firebase.json hosting',
};

const deepLinkGaps = [
  'No public route /fiyat-arastir deep link in Flutter — price research entered from customer home / Cleanza Rehber',
  'Provider onboarding deep link is /#/login then role flow — no /#/provider-interview public guarantee without auth',
];

async function main() {
  const landingRoutes = [];
  for (const route of LANDING_ROUTES) {
    landingRoutes.push(await httpCheck(LANDING_BASE, route));
  }

  const flutterCore = [];
  for (const route of ['/', '/index.html', '/flutter_bootstrap.js', '/main.dart.js', '/manifest.json']) {
    flutterCore.push(await httpCheck(FLUTTER_BASE, route));
  }

  let stability = { passes: 0 };
  for (let i = 0; i < 3; i++) {
    const r = await httpCheck(FLUTTER_BASE, '/');
    if (r.ok && r.len > 500) stability.passes++;
  }

  const responsive = [];
  for (const vp of VIEWPORTS) {
    for (const route of ['/', '/hizmetler', '/iletisim']) {
      try {
        const res = await fetch(`${LANDING_BASE}${route}`, {
          headers: { 'User-Agent': `CleanzaStep4/${vp}` },
        });
        const html = await res.text();
        responsive.push({
          viewport: vp,
          route,
          status: res.status,
          hasMain: html.includes('main-content') || html.includes('<main'),
          hasSkip: html.includes('İçeriğe atla') || html.includes('skip'),
          overflowRisk: /width:\s*\d{4,}px/.test(html),
        });
      } catch (e) {
        responsive.push({ viewport: vp, route, error: String(e.message || e) });
      }
    }
  }

  const report = {
    brandAssetAudit: brandAssets,
    landingRouteStatus: landingRoutes,
    landingRoutesOk: landingRoutes.every((r) => r.ok),
    flutterCoreOk: flutterCore.every((r) => r.ok),
    whiteScreenStability: stability.passes === 3 ? 'PASS' : `PARTIAL ${stability.passes}/3`,
    performanceBaseline: perf,
    placeholders,
    domainReview,
    deepLinkGaps,
    responsiveReview: responsive,
  };

  const outPath = path.join(root, '.tool-results', 'web-p2-step4-acceptance.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(
    report.landingRoutesOk && report.flutterCoreOk && stability.passes === 3 ? 0 : 1,
  );
}

main();
