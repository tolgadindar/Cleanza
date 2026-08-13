/**
 * Visual Demo V2 — authenticated 7-role capture (sandbox localhost:5000).
 */
const fs = require('fs');
const path = require('path');
const {
  requirePassword,
  authSession,
  setActiveTestPersona,
  launchBrowser,
  loginAs,
  softReload,
  bodyText,
} = require('../../tool/phase03_e2e/helpers');

const ROOT = path.resolve(__dirname);
const SHOTS = path.join(ROOT, 'screenshots');
const MANIFEST = path.join(ROOT, 'capture_manifest_v2.json');
const LOCAL = process.env.CLEANZA_DEMO_LOCAL || 'http://127.0.0.1:5000';

const PERSONAS = [
  { key: 'customer', folder: 'customer', storage: 'customer', label: /Müşteri Moduna Geç|^Müşteri /, role: 'Customer' },
  { key: 'provider-standard', folder: 'provider-standard', storage: 'provider_normal', label: /Onaylı Usta|Normal Usta|Usta Moduna/, role: 'Standard Provider' },
  { key: 'provider-badged', folder: 'provider-badged', storage: 'provider_badged', label: /Rozetli Usta/, role: 'Badged Provider' },
  { key: 'discovery-operator', folder: 'discovery-operator', storage: 'discovery_operator', label: /Keşif Operatörü/, role: 'Discovery Operator' },
  { key: 'team-leader', folder: 'team-leader', storage: 'team_leader', label: /Ekip Lideri/, role: 'Team Leader' },
  { key: 'team-member', folder: 'team-member', storage: 'team_member', label: /Ekip Üyesi/, role: 'Team Member' },
  { key: 'corporate-customer', folder: 'corporate-customer', storage: 'corporate_requester', label: /Kurumsal Talep/, role: 'Corporate Customer' },
];

const ROUTES = {
  customer: ['/#/customer-home', '/#/price-research', '/#/job-create', '/#/messages', '/#/settings'],
  'provider-standard': ['/#/provider-home'],
  'provider-badged': ['/#/provider-home'],
  'discovery-operator': ['/#/discovery-home'],
  'team-leader': ['/#/team-workspace'],
  'team-member': ['/#/team-workspace'],
  'corporate-customer': ['/#/corporate-home'],
};

const EXPECT = {
  customer: /Ana Sayfa|Aktif İşim|Müşteri|Kategori/i,
  'provider-standard': /Usta|İşler|Teklif|Ana Sayfa/i,
  'provider-badged': /Rozetli|Usta|İşler/i,
  'discovery-operator': /Keşif|Operatör|Talepleri/i,
  'team-leader': /Ekip|Proje|Çalışma/i,
  'team-member': /Görev|Ekip|Çalışma/i,
  'corporate-customer': /Kurumsal|Organizasyon|Talep/i,
};

let seq = 1;
const records = [];

async function snap(page, folder, name, meta) {
  const file = `${String(seq++).padStart(2, '0')}-${name}.png`;
  const rel = path.join(folder, file).replace(/\\/g, '/');
  fs.mkdirSync(path.join(SHOTS, folder), { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, rel), fullPage: true });
  const text = await bodyText(page);
  const blocker = /NoSuchMethodError|method not found|jU/i.test(text)
    ? 'runtime_error'
    : null;
  records.push({
    ...meta,
    SCREENSHOT_PATH: rel,
    STATUS: blocker ? 'FAIL' : meta.STATUS || 'PASS',
    blocker,
    bodySnippet: text.slice(0, 300),
  });
  return rel;
}

async function openPersonaSheet(page) {
  for (const [x, y] of [[1235, 38], [1260, 36], [1200, 40]]) {
    await page.mouse.click(x, y);
    await page.waitForTimeout(900);
    const item = page.locator('flt-semantics[aria-label="Test Rolünü Değiştir"]');
    if ((await item.count()) > 0) {
      await item.first().click({ force: true });
      await page.waitForTimeout(1200);
      return true;
    }
    await page.keyboard.press('Escape');
  }
  return false;
}

async function pickPersona(page, session, labelRe, storage) {
  if (await openPersonaSheet(page)) {
    for (let i = 0; i < 12; i++) {
      const btn = page.locator('flt-semantics[role="button"]').filter({ hasText: labelRe });
      if ((await btn.count()) > 0) {
        await btn.first().click({ force: true });
        await page.waitForTimeout(4500);
        return 'ui';
      }
      await page.mouse.wheel(0, 350);
      await page.waitForTimeout(300);
    }
  }
  await setActiveTestPersona(session, storage);
  await softReload(page);
  await page.waitForTimeout(3500);
  return 'api';
}

async function main() {
  requirePassword();
  const session = await authSession();
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const results = { roles: {}, ok: true };
  try {
    await loginAs(page, 0);
    await snap(page, 'customer', 'customer-home-after-login', {
      SCREEN_ID: 'V2-CUST-01',
      ROLE: 'Customer',
      ROUTE: '/customer-home',
    });

    for (const p of PERSONAS) {
      const via = await pickPersona(page, session, p.label, p.storage);
      const roleResults = [];
      for (const route of ROUTES[p.key] || []) {
        await page.goto(`${LOCAL}${route}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
        await page.waitForTimeout(4000);
        const text = await bodyText(page);
        const expectRe = EXPECT[p.key];
        const pass = expectRe ? expectRe.test(text) && !/Nasıl devam etmek istersin/i.test(text) : true;
        await snap(page, p.folder, `${p.key}${route.replace(/[^a-z0-9]+/gi, '-')}`, {
          SCREEN_ID: `V2-${p.key}-${route}`,
          ROLE: p.role,
          ROUTE: route,
          STATUS: pass ? 'PASS' : 'FAIL',
          DEMO_ACCESS_METHOD: `Persona (${via})`,
        });
        roleResults.push({ route, pass });
        if (!pass) results.ok = false;
      }
      results.roles[p.key] = { via, routes: roleResults, pass: roleResults.every((r) => r.pass) };
    }

    fs.writeFileSync(MANIFEST, JSON.stringify({ records, results, finishedAt: new Date().toISOString() }, null, 2));
    console.log(JSON.stringify({ ok: results.ok, records: records.length, roles: results.roles }, null, 2));
    if (!results.ok) process.exit(1);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(String(e).slice(0, 500));
  process.exit(1);
});
