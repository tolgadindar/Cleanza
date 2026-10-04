/**
 * Web P2 Step 2 validation scans (local, no deploy).
 * Run: node scripts/validate-step2.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = path.join(root, "app");
const publicDir = path.join(root, "public");

const ROUTES = [
  "/",
  "/hizmetler",
  "/ustalar-icin",
  "/nasil-calisir",
  "/fiyat-arastir",
  "/guvenlik",
  "/garanti-ve-uyusmazlik",
  "/hizmet-bolgeleri",
  "/sss",
  "/iletisim",
  "/hakkimizda",
  "/gizlilik",
  "/mesafeli-satis",
  "/teslimat-iade",
];

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else if (/\.(tsx?|css|json|svg)$/.test(entry.name)) acc.push(full);
  }
  return acc;
}

const files = walk(root);
const text = files
  .filter((f) => !f.includes("scripts/validate-step2"))
  .map((f) => fs.readFileSync(f, "utf8"))
  .join("\n");

const results = {
  brokenLinks: [],
  missingAssets: [],
  legacyDomains: [],
  legacyVendor: [],
  placeholderPhones: [],
  secretPatterns: [],
};

// Internal hrefs
const hrefRe = /href=["'](\/[^"'#?]+)["']/g;
const hrefs = new Set();
let m;
while ((m = hrefRe.exec(text))) hrefs.add(m[1]);

for (const href of hrefs) {
  if (href.startsWith("http")) continue;
  const routePath = href.replace(/\/$/, "") || "/";
  const fsPath =
    routePath === "/"
      ? path.join(appDir, "page.tsx")
      : path.join(appDir, routePath.slice(1), "page.tsx");
  if (!fs.existsSync(fsPath)) {
    results.brokenLinks.push({ href, reason: "no page.tsx" });
  }
}

// Asset refs
const assetRe = /(?:src|href)=["'](\/[^"']+\.(?:png|svg|jpg|jpeg|webp|ico))["']/g;
while ((m = assetRe.exec(text))) {
  const asset = m[1];
  const file = path.join(publicDir, asset.replace(/^\//, ""));
  if (!fs.existsSync(file)) {
    results.missingAssets.push(asset);
  }
}

// Legacy domains
const legacyDomainPatterns = [
  /cleanza\.com(?!\.tr)/gi,
  /localhost:\d+/gi,
  /web-app/gi,
  /apps\.apple\.com/gi,
  /play\.google\.com/gi,
];
for (const re of legacyDomainPatterns) {
  const hits = text.match(re);
  if (hits) results.legacyDomains.push(...[...new Set(hits)]);
}

// Legacy vendor (TDİ, old company names in landing only - exclude if in placeholder context)
const vendorPatterns = [/TDİ BİLİŞİM/gi, /iyzico-logo\.png/gi, /Professional Services Platform/gi];
for (const re of vendorPatterns) {
  const hits = text.match(re);
  if (hits) results.legacyVendor.push(...[...new Set(hits)]);
}

// Fake phones
// Gerçek, doğrulanmış hatlar (0850 sesli asistan + WhatsApp) sahte telefon sayılmaz.
const REAL_PHONES = [/0850[\s-]?303[\s-]?12[\s-]?35/g, /0544[\s-]?199[\s-]?50[\s-]?35/g];
let textForPhones = text;
for (const real of REAL_PHONES) textForPhones = textForPhones.replace(real, '');
const phonePatterns = [/0850[\s-]?\d/gi, /\+90\s*5\d{2}/g, /0\s*5\d{2}[\s-]?\d{3}/g];
for (const re of phonePatterns) {
  const hits = textForPhones.match(re);
  if (hits) results.placeholderPhones.push(...[...new Set(hits)]);
}

// Secret patterns
const secretPatterns = [
  /AIza[0-9A-Za-z_-]{10,}/g,
  /sk_live_[0-9a-zA-Z]+/g,
  /BEGIN (?:RSA )?PRIVATE KEY/g,
];
for (const re of secretPatterns) {
  const hits = text.match(re);
  if (hits) results.secretPatterns.push(...hits);
}

// 81 il claim
const eightyOne = /81\s*il/gi.test(text);

console.log(JSON.stringify({ routes: ROUTES.length, eightyOneClaim: eightyOne, ...results }, null, 2));
process.exit(
  results.brokenLinks.length ||
    results.missingAssets.length ||
    results.legacyDomains.length ||
    results.legacyVendor.length ||
    results.placeholderPhones.length ||
    results.secretPatterns.length ||
    eightyOne
    ? 1
    : 0
);
