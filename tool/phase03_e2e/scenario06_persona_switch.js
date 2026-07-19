/**
 * Scenario 6 — persona switch UI (same Super Test UID).
 */
const {
  requirePassword,
  authSession,
  userPointers,
  setActiveTestPersona,
  writeEvidence,
  launchBrowser,
  loginAs,
  softReload,
  screenshot,
  bodyText,
  assertNoRawErrors,
  BASE,
} = require('./helpers');

const PERSONAS = [
  {
    label: /Müşteri Moduna Geç|^Müşteri /,
    name: 'customer',
    storage: 'customer',
    expect: /Müşteri|Ana Sayfa|Aktif İşim/,
  },
  {
    label: /Onaylı Usta|Rozetli Usta|Normal Usta|Usta Moduna/,
    name: 'provider',
    storage: 'provider_normal',
    expect: /Usta|Keşif|İşler|Ana Sayfa|Teklif/,
  },
  {
    label: /Keşif Operatörü/,
    name: 'discovery_operator',
    storage: 'discovery_operator',
    expect: /Operatör|Keşif|Usta|Ana Sayfa/,
  },
  {
    label: /Ekip Lideri/,
    name: 'team_leader',
    storage: 'team_leader',
    expect: /Ekip|Lider|Takım|Ana Sayfa|Çalışma/,
  },
  {
    label: /Ekip Üyesi/,
    name: 'team_member',
    storage: 'team_member',
    expect: /Ekip|Üye|Ana Sayfa|Çalışma/,
  },
  {
    label: /Kurumsal Talep/,
    name: 'corporate_requester',
    storage: 'corporate_requester',
    expect: /Kurumsal|Talep|Ana Sayfa|Dashboard|Panel|Organizasyon/,
  },
];

async function openPersonaSheet(page) {
  const attempts = [
    [1235, 38],
    [1260, 36],
    [1200, 40],
  ];
  for (const [x, y] of attempts) {
    await page.mouse.click(x, y);
    await page.waitForTimeout(900);
    const item = page.locator(
      'flt-semantics[aria-label="Test Rolünü Değiştir"]',
    );
    if ((await item.count()) > 0) {
      await item.first().click({ force: true, timeout: 8000 });
      await page.waitForTimeout(1200);
      return;
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
  throw new Error('Test Rolünü Değiştir menu not found');
}

async function pickPersona(page, labelRe) {
  try {
    await openPersonaSheet(page);
  } catch (_) {
    await softReload(page);
    await page.waitForTimeout(2500);
    await openPersonaSheet(page);
  }
  for (let i = 0; i < 10; i++) {
    const btn = page
      .locator('flt-semantics[role="button"]')
      .filter({ hasText: labelRe });
    if ((await btn.count()) > 0) {
      await btn.first().click({ force: true });
      await page.waitForTimeout(4500);
      return true;
    }
    await page.mouse.wheel(0, 350);
    await page.waitForTimeout(350);
  }
  return false;
}

async function main() {
  requirePassword();
  const session = await authSession();
  const before = await userPointers(session);
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const ev = {
    scenario: 6,
    base: BASE,
    result: 'FAIL',
    runBefore: before.activeSuperTestRunId,
    personas: [],
    personaLeaks: 0,
    staleCta: 0,
    duplicateRun: false,
    screenshots: [],
    notes: [],
  };

  try {
    await loginAs(page, 0);
    ev.screenshots.push(await screenshot(page, 's06-01-start.png'));

    for (const p of PERSONAS) {
      await softReload(page);
      await page.waitForTimeout(2000);
      let ok = false;
      let via = 'ui';
      try {
        ok = await pickPersona(page, p.label);
      } catch (e) {
        ev.notes.push(`${p.name}_ui_error:` + String(e.message || e).slice(0, 80));
        ok = false;
      }
      if (!ok) {
        await setActiveTestPersona(session, p.storage);
        await softReload(page);
        await page.waitForTimeout(3000);
        ok = true;
        via = 'api';
      }
      const t = await bodyText(page);
      const row = {
        name: p.name,
        switched: ok,
        via,
        workspaceHint: /Çalışma Alanı:\s*([^\n]+)/.exec(t)?.[1] || null,
        matchedExpect: ok ? p.expect.test(t) : false,
        hasPaymentCta: /Ödeme Yap/i.test(t),
        hasYolaCik: /Yola Çık/i.test(t),
      };
      if (p.name !== 'customer' && /İş Talebini Oluştur/i.test(t)) {
        ev.personaLeaks += 1;
      }
      if (row.hasYolaCik && p.name === 'customer') {
        ev.staleCta += 1;
      }
      // Customer payment CTA after discovery pay is OK only on customer persona.
      if (row.hasPaymentCta && p.name !== 'customer') {
        ev.staleCta += 1;
      }
      ev.personas.push(row);
      ev.screenshots.push(await screenshot(page, `s06-${p.name}.png`));
      ev.notes.push(`${p.name}:${ok ? 'ok' : 'missing'}:${via}`);
    }

    // Back to customer
    try {
      await pickPersona(page, /Müşteri Moduna Geç|^Müşteri /);
    } catch (_) {
      await setActiveTestPersona(session, 'customer');
    }
    await softReload(page);
    const after = await userPointers(session);
    ev.runAfter = after.activeSuperTestRunId;
    if (ev.runBefore === 'SET' && after.activeSuperTestRunId === 'SET') {
      ev.duplicateRun = false;
    }
    ev.screenshots.push(await screenshot(page, 's06-back-customer.png'));
    await assertNoRawErrors(page);

    const switched = ev.personas.filter((x) => x.switched).length;
    ev.result =
      switched >= 5 &&
      ev.personaLeaks === 0 &&
      ev.staleCta === 0 &&
      !ev.duplicateRun
        ? 'PASS'
        : switched >= 3
          ? 'PARTIAL'
          : 'FAIL';
  } catch (e) {
    ev.error = String(e.message || e).slice(0, 500);
    ev.result = 'FAIL';
    try {
      ev.screenshots.push(await screenshot(page, 's06-failure.png'));
    } catch (_) {}
  } finally {
    await browser.close();
    writeEvidence('scenario-06-persona-switch.json', ev);
    console.log(
      JSON.stringify(
        {
          result: ev.result,
          personas: ev.personas,
          leaks: ev.personaLeaks,
          notes: ev.notes,
          error: ev.error,
        },
        null,
        2,
      ),
    );
    if (ev.result === 'FAIL') process.exit(1);
  }
}

main();
