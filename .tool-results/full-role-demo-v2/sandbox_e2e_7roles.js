/**
 * Sandbox 7-role E2E — Super Test on localhost:5000 after deploy.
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
  assertNoRawErrors,
} = require('../../tool/phase03_e2e/helpers');

const OUT = path.resolve(__dirname, 'sandbox_e2e_7roles.json');
const LOCAL = process.env.CLEANZA_E2E_BASE || 'http://127.0.0.1:5000';

const ROLES = [
  { name: 'customer', storage: 'customer', route: '/#/customer-home', expect: /Ana Sayfa|Aktif İşim|Müşteri/i },
  { name: 'provider_standard', storage: 'provider_normal', route: '/#/provider-home', expect: /Usta|İşler|Teklif/i },
  { name: 'provider_badged', storage: 'provider_badged', route: '/#/provider-home', expect: /Rozetli|Usta|İşler/i },
  { name: 'discovery_operator', storage: 'discovery_operator', route: '/#/discovery-home', expect: /Keşif|Operatör|Talepleri/i },
  { name: 'team_leader', storage: 'team_leader', route: '/#/team-workspace', expect: /Ekip|Proje|Çalışma/i },
  { name: 'team_member', storage: 'team_member', route: '/#/team-workspace', expect: /Görev|Ekip|Çalışma/i },
  { name: 'corporate_customer', storage: 'corporate_requester', route: '/#/corporate-home', expect: /Kurumsal|Organizasyon|Talep/i },
];

async function main() {
  requirePassword();
  const session = await authSession();
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const results = [];
  try {
    await loginAs(page, 0);
    await assertNoRawErrors(page);

    for (const role of ROLES) {
      await setActiveTestPersona(session, role.storage);
      await softReload(page);
      await page.waitForTimeout(2000);
      await page.goto(`${LOCAL}${role.route}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.waitForTimeout(4500);
      const text = await bodyText(page);
      const jU = /NoSuchMethodError|method not found|jU/i.test(text);
      const picker = /Nasıl devam etmek istersin/i.test(text);
      const contentOk = role.expect.test(text);
      const pass = !jU && !picker && contentOk;
      results.push({
        role: role.name,
        route: role.route,
        pass,
        jU,
        picker,
        contentOk,
        snippet: text.slice(0, 180),
      });
    }

    const ok = results.every((r) => r.pass);
    fs.writeFileSync(OUT, JSON.stringify({ ok, results, at: new Date().toISOString() }, null, 2));
    console.log(JSON.stringify({ ok, results }, null, 2));
    if (!ok) process.exit(1);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(String(e).slice(0, 400));
  process.exit(1);
});
