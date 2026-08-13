/**
 * Authenticated multi-role capture via UI login + persona switch (sandbox only).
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
  screenshot: phaseShot,
} = require('../../tool/phase03_e2e/helpers');

const ROOT = path.resolve(__dirname);
const SHOTS = path.join(ROOT, 'screenshots');
const MANIFEST_APPEND = path.join(ROOT, 'capture_manifest_auth.json');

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
  customer: ['/#/customer-home', '/#/price-research', '/#/job-create', '/#/messages', '/#/account/settings'],
  'provider-standard': ['/#/provider-home'],
  'provider-badged': ['/#/provider-home'],
  'discovery-operator': ['/#/provider-home'],
  'team-leader': ['/#/team-workspace'],
  'team-member': ['/#/team-workspace'],
  'corporate-customer': ['/#/corporate-home'],
};

let seq = 50;
const records = [];

async function snap(page, folder, name, meta) {
  const file = `${String(seq++).padStart(2, '0')}-${name}.png`;
  const rel = path.join(folder, file).replace(/\\/g, '/');
  fs.mkdirSync(path.join(SHOTS, folder), { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, rel), fullPage: true });
  const text = await bodyText(page);
  records.push({
    ...meta,
    SCREENSHOT_PATH: rel,
    bodySnippet: text.slice(0, 240),
    RAW_INTERNAL_TEXT_VISIBLE: /testRunId|supertest:|NoSuchMethodError/i.test(text) ? 'YES' : 'NO',
    ENGLISH_TEXT_VISIBLE: /\b(Submit|Cancel|Dashboard|Settings)\b/.test(text) ? 'YES' : 'NO',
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
    for (let i = 0; i < 10; i++) {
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
  try {
    await loginAs(page, 0);
    await snap(page, 'customer', 'auth-customer-home', {
      SCREEN_ID: 'CUST-LIVE-01',
      SCREEN_NAME: 'Müşteri ana sayfa (UI login)',
      ROLE: 'Customer',
      ROUTE: '/customer-home',
      DEMO_ACCESS_METHOD: 'Super Test UI login',
    });

    for (const p of PERSONAS) {
      const via = await pickPersona(page, session, p.label, p.storage);
      for (const route of ROUTES[p.key] || []) {
        await page.goto(`http://127.0.0.1:5000/#${route.replace('/#', '')}`, {
          waitUntil: 'domcontentloaded',
          timeout: 120000,
        });
        await page.waitForTimeout(4000);
        await snap(page, p.folder, `${p.key}-${route.replace(/[^a-z0-9]+/gi, '-')}`, {
          SCREEN_ID: `${p.key.toUpperCase()}-${route}`,
          SCREEN_NAME: `${p.role} — ${route}`,
          ROLE: p.role,
          ROUTE: route,
          DEMO_ACCESS_METHOD: `Persona switch (${via})`,
        });
      }
    }

    // Mobile customer home
    await pickPersona(page, session, /Müşteri/, 'customer');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://127.0.0.1:5000/#/customer-home', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3500);
    await snap(page, 'customer', 'customer-home-mobile', {
      SCREEN_ID: 'CUST-MOB-01',
      SCREEN_NAME: 'Müşteri ana sayfa mobil',
      ROLE: 'Customer',
      ROUTE: '/customer-home',
      DEMO_ACCESS_METHOD: 'Super Test UI login',
    });

    fs.writeFileSync(MANIFEST_APPEND, JSON.stringify({ records, finishedAt: new Date().toISOString() }, null, 2));
    console.log(JSON.stringify({ ok: true, records: records.length }, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
