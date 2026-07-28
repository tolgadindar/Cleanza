/**
 * Generate Cleanza brand derivatives from assets/brand/cleanza-master.png
 * Run: node tool/generate_brand_assets.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from '../web-landing/node_modules/sharp/lib/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const legacyDir = path.join(root, 'assets', 'cleanza-master.png');
const brandDir = path.join(root, 'assets', 'brand');
const masterPath = path.join(brandDir, 'cleanza-master.png');
const imagesDir = path.join(root, 'assets', 'images');
const webIconsDir = path.join(root, 'web', 'icons');
const landingPublic = path.join(root, 'web-landing', 'public');

const OLIVE = { r: 47, g: 62, b: 46, alpha: 1 }; // #2F3E2E

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function resolveSourceMaster() {
  if (fs.existsSync(masterPath)) return masterPath;
  const candidates = [
    path.join(legacyDir, 'Welcoming Emblem Logo for Cleanza.png'),
    path.join(legacyDir, 'logo.png'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('Master logo source not found');
}

async function fitPng(input, outPath, size, { padding = 0.12, bg = null } = {}) {
  const inner = Math.round(size * (1 - padding * 2));
  const resized = await sharp(input)
    .resize(inner, inner, { fit: 'inside', withoutEnlargement: false })
    .png({ compressionLevel: 9, palette: false })
    .toBuffer();
  const meta = await sharp(resized).metadata();
  const left = Math.floor((size - meta.width) / 2);
  const top = Math.floor((size - meta.height) / 2);
  let pipeline = sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: bg ?? { r: 0, g: 0, b: 0, alpha: 0 },
    },
  }).composite([{ input: resized, left, top }]);
  await pipeline.png({ compressionLevel: 9 }).toFile(outPath);
}

async function ogImage(input, outPath) {
  const w = 1200;
  const h = 630;
  const emblem = await sharp(input)
    .resize(360, 360, { fit: 'inside' })
    .png()
    .toBuffer();
  const meta = await sharp(emblem).metadata();
  const left = Math.floor((w - meta.width) / 2);
  const top = Math.floor((h - meta.height) / 2 - 40);
  await sharp({
    create: { width: w, height: h, channels: 4, background: OLIVE },
  })
    .composite([{ input: emblem, left, top }])
    .png({ compressionLevel: 9 })
    .toFile(outPath);
}

async function appLogo(input, outPath, maxDim = 512) {
  await sharp(input)
    .resize(maxDim, maxDim, { fit: 'inside', withoutEnlargement: false })
    .png({ compressionLevel: 9 })
    .toFile(outPath);
}

async function main() {
  ensureDir(brandDir);
  ensureDir(imagesDir);
  ensureDir(webIconsDir);
  ensureDir(landingPublic);

  const source = resolveSourceMaster();
  if (!fs.existsSync(masterPath)) {
    fs.copyFileSync(source, masterPath);
  }

  const master = masterPath;

await appLogo(master, path.join(imagesDir, 'cleanza-logo.png'), 320);

  for (const name of ['onboarding1.png', 'onboarding2.png', 'onboarding3.png']) {
    const src = path.join(legacyDir, name);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(imagesDir, name));
    }
  }

  const iconSrc = path.join(legacyDir, 'uygulama_ıcon.png');
  if (fs.existsSync(iconSrc)) {
    fs.copyFileSync(iconSrc, path.join(imagesDir, 'uygulama_icon.png'));
  }

  const sizes = [
    ['favicon.png', 32],
    ['apple-touch-icon.png', 180],
    ['icon-192.png', 192],
    ['icon-512.png', 512],
    ['cleanza-logo.png', 256],
  ];

  for (const [name, size] of sizes) {
    await fitPng(master, path.join(landingPublic, name), size, { padding: 0.1 });
  }

  await ogImage(master, path.join(landingPublic, 'og-image.png'));

  await fitPng(master, path.join(webIconsDir, 'Icon-192.png'), 192, { padding: 0.1 });
  await fitPng(master, path.join(webIconsDir, 'Icon-512.png'), 512, { padding: 0.1 });
  await fitPng(master, path.join(webIconsDir, 'Icon-maskable-192.png'), 192, { padding: 0.2 });
  await fitPng(master, path.join(webIconsDir, 'Icon-maskable-512.png'), 512, { padding: 0.2 });
  await fitPng(master, path.join(root, 'web', 'favicon.png'), 32, { padding: 0.08 });

  const svgPlaceholder = path.join(landingPublic, 'cleanza-logo.svg');
  if (fs.existsSync(svgPlaceholder)) fs.unlinkSync(svgPlaceholder);

  const report = {
    master: masterPath,
    source,
    outputs: [
      path.join(imagesDir, 'cleanza-logo.png'),
      path.join(landingPublic, 'cleanza-logo.png'),
      path.join(landingPublic, 'og-image.png'),
      path.join(webIconsDir, 'Icon-512.png'),
    ].map((p) => ({
      file: path.relative(root, p),
      bytes: fs.statSync(p).size,
    })),
  };
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
