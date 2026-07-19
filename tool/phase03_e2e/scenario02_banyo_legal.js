/**
 * Scenario 2 — Banyo Tadilatı + legal return (strict PASS criteria).
 */
const path = require('path');
const {
  requirePassword,
  authSession,
  countCustomerJobs,
  userPointers,
  writeEvidence,
  launchBrowser,
  loginAs,
  screenshot,
  bodyText,
  clickText,
  assertNoRawErrors,
  typeIntoFlutterInput,
  BASE,
} = require('./helpers');

const FIXTURE = path.join(__dirname, 'fixtures', 'test-photo.jpg');

async function clickButton(page, re) {
  const btn = page.locator('flt-semantics[role="button"]').filter({ hasText: re });
  if ((await btn.count()) > 0) {
    await btn.first().click({ force: true });
  } else {
    await page.getByText(re).first().click({ force: true });
  }
  await page.waitForTimeout(800);
}

async function clickOption(page, label, which = 'first') {
  const re = typeof label === 'string' ? new RegExp(`^${label}$`) : label;
  const btn = page.locator('flt-semantics[role="button"]').filter({ hasText: re });
  const n = await btn.count();
  if (n > 0) {
    const idx = which === 'last' ? n - 1 : which === 'second' ? Math.min(1, n - 1) : 0;
    await btn.nth(idx).click({ force: true });
  } else {
    await page.getByText(re).first().click({ force: true });
  }
  await page.waitForTimeout(400);
}

/** Click the option button whose center is below the question text. */
async function clickOptionBelowQuestion(page, questionRe, optionLabel) {
  const clicked = await page.evaluate(
    ({ questionSource, optionLabel: opt }) => {
      const qRe = new RegExp(questionSource, 'i');
      const nodes = [...document.querySelectorAll('flt-semantics')];
      let questionEl = null;
      for (const el of nodes) {
        const t = (el.innerText || el.getAttribute('aria-label') || '').trim();
        if (qRe.test(t) && t.length < 80) {
          questionEl = el;
          break;
        }
      }
      if (!questionEl) return false;
      const qBox = questionEl.getBoundingClientRect();
      const candidates = nodes.filter((el) => {
        const role = el.getAttribute('role');
        const t = (el.innerText || '').trim();
        if (role !== 'button' || t !== opt) return false;
        const b = el.getBoundingClientRect();
        return b.top >= qBox.top - 4 && b.width > 0 && b.height > 0;
      });
      if (!candidates.length) return false;
      // Prefer the nearest option below the question
      candidates.sort(
        (a, b) =>
          a.getBoundingClientRect().top - b.getBoundingClientRect().top,
      );
      candidates[0].click();
      return true;
    },
    { questionSource: questionRe.source || String(questionRe), optionLabel },
  );
  await page.waitForTimeout(400);
  return clicked;
}

async function safeTypeFirstInput(page, value) {
  const inputs = page.locator('input:not([type="password"]):not([type="file"]), textarea');
  const n = await inputs.count();
  if (n < 1) return false;
  try {
    await typeIntoFlutterInput(page, inputs.first(), value);
    return true;
  } catch (_) {
    return false;
  }
}

async function attachPhoto(page, ev) {
  try {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser', { timeout: 20000 }),
      clickButton(page, /Fotoğraf çek/),
    ]);
    await chooser.setFiles(FIXTURE);
    await page.waitForTimeout(2500);
    // Preview sheet: Paylaş confirms, İptal cancels
    for (let i = 0; i < 8; i++) {
      const t = await bodyText(page);
      if (/Paylaş/i.test(t) && /Önizleme|İptal/i.test(t)) {
        await clickButton(page, /^Paylaş$/);
        await page.waitForTimeout(1500);
        continue;
      }
      if (/dosya seçildi|1 dosya|Fotoğraf çek/i.test(t) && !/Önizleme/i.test(t)) {
        break;
      }
      await page.waitForTimeout(500);
    }
    const after = await bodyText(page);
    if (/dosya seçildi|1 dosya/i.test(after)) {
      ev.notes.push('media_attached');
    } else if (/Önizleme/i.test(after)) {
      ev.notes.push('media_preview_stuck');
    } else {
      ev.notes.push('media_attach_uncertain');
    }
  } catch (e) {
    ev.notes.push('media_attach_failed:' + String(e.message || e).slice(0, 160));
  }
}

async function answerCurrentStep(page, ev) {
  const t = await bodyText(page);

  if (/İş Talebini Oluştur/i.test(t)) return 'summary';

  if (/Tam olarak ne yapılacak/i.test(t)) {
    // Already selected from home navigation; just continue
    return 'service';
  }

  if (/Tadilat alanı|Tahmini alan/i.test(t)) {
    await safeTypeFirstInput(page, 'Banyo');
    const inputs = page.locator('input:not([type="password"]):not([type="file"])');
    if ((await inputs.count()) >= 2) {
      try {
        await typeIntoFlutterInput(page, inputs.nth(1), '8');
      } catch (_) {}
    }
    await clickOption(page, 'Evet').catch(() => {});
    return 'details1';
  }

  if (/Moloz|Malzeme kimden|Keşif gerekli/i.test(t)) {
    await clickOptionBelowQuestion(page, /Moloz çıkacak mı/, 'Hayır');
    await clickOptionBelowQuestion(page, /Malzeme kimden/, 'Usta getirsin');
    await clickOptionBelowQuestion(page, /Keşif gerekli mi/, 'Evet');
    // Fallback if geometry click missed
    const t2 = await bodyText(page);
    if (!/Keşif gerekli mi\?[\s\S]{0,40}Evet/i.test(t2)) {
      await clickOption(page, 'Evet', 'last');
    }
    return 'details2';
  }

  if (/kullanımda|saat sınır|izni gerekiyor/i.test(t)) {
    const yesButtons = page.locator('flt-semantics[role="button"]').filter({
      hasText: /^Evet$/,
    });
    const count = await yesButtons.count();
    for (let i = 0; i < count; i++) {
      await yesButtons.nth(i).click({ force: true }).catch(() => {});
      await page.waitForTimeout(250);
    }
    return 'details3';
  }

  if (/Fotoğraf veya video|Fotoğraf çek/i.test(t)) {
    const already = /dosya seçildi|1 dosya/i.test(t);
    if (!already) await attachPhoto(page, ev);
    return 'media';
  }

  if (/İş nerede|açık adres/i.test(t)) {
    // Select neighborhood via searchable dropdown
    if (/Mahalle Seç/i.test(t)) {
      await clickText(page, /Mahalle Seç/);
      await page.waitForTimeout(1000);
      const search = page.locator('input:not([type="password"]):not([type="file"])').first();
      if ((await search.count()) > 0) {
        await typeIntoFlutterInput(page, search, 'Akıncı').catch(() => {});
        await page.waitForTimeout(600);
      }
      await clickText(page, /^Akıncı$/).catch(async () => {
        await clickText(page, /Akıncı/);
      });
      await page.waitForTimeout(800);
    }
    // Full address — prefer textarea/last input with Açık Adres
    const inputs = page.locator(
      'textarea, input:not([type="password"]):not([type="file"])',
    );
    const n = await inputs.count();
    if (n >= 1) {
      try {
        await typeIntoFlutterInput(
          page,
          inputs.nth(n - 1),
          'Akıncı Mah. Gül Sokak No 12 Daire 5',
        );
      } catch (_) {}
    }
    return 'address';
  }

  if (/Mekan ve erişim|Asansör|Park|Kaçıncı kat/i.test(t)) {
    await safeTypeFirstInput(page, '3');
    await clickOptionBelowQuestion(page, /Asansör var mı/, 'Var');
    await clickOptionBelowQuestion(page, /Araç park yeri/, 'Kapı önü var');
    // Fallbacks
    if (!/Asansör[\s\S]{0,60}Var/i.test(await bodyText(page))) {
      await clickOption(page, 'Var', 'first');
    }
    await clickText(page, /Kapı önü var/).catch(() => {});
    return 'site';
  }

  if (/Ne zaman|Aciliyet|Planlı|Tercih edilen/i.test(t)) {
    await clickOptionBelowQuestion(page, /Ne zaman yapılmalı/, 'Planlı iş');
    await clickOptionBelowQuestion(page, /Tercih edilen tarih/, 'En kısa zamanda');
    await clickOptionBelowQuestion(
      page,
      /Tercih edilen saat/,
      'Sabah',
    ).catch(async () => {
      await clickText(page, /Sabah|Öğlen|Akşam|Fark etmez/).catch(() => {});
    });
    return 'schedule';
  }

  if (/Kısa açıklama|özel detay/i.test(t)) {
    await safeTypeFirstInput(
      page,
      'Banyo fayansları sökülecek, tesisat yenilenecek ve seramik döşenecek. Su kaçağı yok.',
    );
    return 'description';
  }

  return 'other';
}

async function advanceWizard(page, ev) {
  for (let step = 0; step < 30; step++) {
    await assertNoRawErrors(page);
    let t = await bodyText(page);
    // Dismiss stuck preview if any
    if (/Önizleme/i.test(t) && /Paylaş/i.test(t)) {
      await clickButton(page, /^Paylaş$/);
      await page.waitForTimeout(1500);
      t = await bodyText(page);
    }
    const kind = await answerCurrentStep(page, ev);
    ev.notes.push(`step${step}=${kind}`);
    if (kind === 'summary') return 'summary';

    t = await bodyText(page);
    if (/Devam Et/i.test(t)) {
      await clickButton(page, /Devam Et/);
      await page.waitForTimeout(1500);
      continue;
    }
    break;
  }
  return 'unknown';
}

async function main() {
  requirePassword();
  const session = await authSession();
  const before = await countCustomerJobs(session);
  const pointersBefore = await userPointers(session);
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const consoleErrors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(String(m.text()).slice(0, 200));
  });

  const ev = {
    scenario: 2,
    base: BASE,
    result: 'FAIL',
    beforeJobCount: before,
    pointersBefore,
    afterLegalJobCount: null,
    afterSubmitJobCount: null,
    afterRefreshJobCount: null,
    afterHistoryJobCount: null,
    legalShown: false,
    primaryCtaCount: null,
    screenshots: [],
    notes: [],
    consoleErrorCount: 0,
  };

  try {
    if (pointersBefore.hasActiveCustomerFlow) {
      throw new Error(
        'Active customer flow still set — controlled create slot required before scenario 2',
      );
    }

    await loginAs(page, 0);
    ev.screenshots.push(await screenshot(page, 's02-01-after-login.png'));

    await clickText(page, /^Tadilat$/);
    await page.waitForTimeout(1500);
    await clickText(page, /Banyo Tadilatı/);
    await page.waitForTimeout(2500);
    ev.screenshots.push(await screenshot(page, 's02-02-intake.png'));

    // Step 1 already has Banyo selected — continue
    if (/Devam Et/i.test(await bodyText(page))) {
      await clickButton(page, /Devam Et/);
      await page.waitForTimeout(1500);
    }

    const phase = await advanceWizard(page, ev);
    ev.notes.push('wizard_phase=' + phase);
    ev.screenshots.push(await screenshot(page, 's02-03-before-legal-or-submit.png'));

    let t = await bodyText(page);
    if (!/İş Talebini Oluştur/i.test(t)) {
      throw new Error('Did not reach summary CTA; last=' + t.slice(0, 200));
    }

    ev.primaryCtaCount = (t.match(/İş Talebini Oluştur/g) || []).length;

    await clickButton(page, /İş Talebini Oluştur/);
    await page.waitForTimeout(4000);
    t = await bodyText(page);

    // Discovery pre-create confirm (project planning modal)
    if (/Keşif Talebi Oluştur|Bu Talep Proje Olarak/i.test(t)) {
      ev.notes.push('discovery_confirm_shown');
      ev.screenshots.push(await screenshot(page, 's02-03b-discovery-confirm.png'));
      await clickButton(page, /Keşif Talebi Oluştur/);
      await page.waitForTimeout(6000);
      t = await bodyText(page);
    }

    const legal =
      /Sözleşmeleri Kabul Et|Gerekli sözleşmeler|sözleşmeleri kabul/i.test(t) ||
      (/Sözleşme/i.test(t) && /Kabul/i.test(t));
    ev.legalShown = legal;

    if (legal) {
      ev.screenshots.push(await screenshot(page, 's02-04-legal.png'));
      await clickButton(page, /Sözleşmeleri Kabul Et|Kabul Et|Kabul ediyorum/i);
      await page.waitForTimeout(6000);
      ev.screenshots.push(await screenshot(page, 's02-05-returned.png'));
      const mid = await countCustomerJobs(session);
      ev.afterLegalJobCount = mid;
      if (mid !== before) {
        throw new Error(`Legal side-effect created jobs (${before}→${mid})`);
      }
      ev.notes.push('legal_side_effects=0');
      t = await bodyText(page);
      // After legal return, may need discovery confirm again or direct submit CTA
      if (/Keşif Talebi Oluştur/i.test(t) && !/İş Talebini Oluştur/i.test(t)) {
        await clickButton(page, /Keşif Talebi Oluştur/);
        await page.waitForTimeout(8000);
      } else if (/İş Talebini Oluştur/i.test(t)) {
        await clickButton(page, /İş Talebini Oluştur/);
        await page.waitForTimeout(4000);
        t = await bodyText(page);
        if (/Keşif Talebi Oluştur/i.test(t)) {
          await clickButton(page, /Keşif Talebi Oluştur/);
          await page.waitForTimeout(10000);
        } else {
          await page.waitForTimeout(8000);
        }
      } else {
        throw new Error('Submit CTA missing after legal return');
      }
    } else {
      ev.afterLegalJobCount = before;
      ev.notes.push('legal_not_shown_documents_may_already_exist');
      // If still on confirm, already clicked; wait for create
      await page.waitForTimeout(10000);
    }

    const after = await countCustomerJobs(session);
    ev.afterSubmitJobCount = after;
    ev.delta = after - before;
    ev.screenshots.push(await screenshot(page, 's02-06-after-submit.png'));
    await assertNoRawErrors(page);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(5000);
    ev.afterRefreshJobCount = await countCustomerJobs(session);

    await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await page.waitForTimeout(2000);
    await page.goForward({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await page.waitForTimeout(2000);
    ev.afterHistoryJobCount = await countCustomerJobs(session);

    ev.consoleErrorCount = consoleErrors.filter((x) =>
      /permission-denied|firebase_auth|FirestoreError/i.test(x),
    ).length;
    ev.pointersAfter = await userPointers(session);

    const pass =
      ev.afterLegalJobCount === before &&
      ev.delta === 1 &&
      ev.afterRefreshJobCount === after &&
      ev.afterHistoryJobCount === after &&
      ev.consoleErrorCount === 0;

    ev.result = pass ? 'PASS' : 'FAIL';
    if (!pass) {
      ev.notes.push(
        `fail_detail legal=${ev.afterLegalJobCount} delta=${ev.delta} refresh=${ev.afterRefreshJobCount} history=${ev.afterHistoryJobCount}`,
      );
    }
  } catch (e) {
    ev.error = String(e.message || e).slice(0, 500);
    ev.result = 'FAIL';
    try {
      ev.screenshots.push(await screenshot(page, 's02-failure.png'));
    } catch (_) {}
  } finally {
    await browser.close();
    writeEvidence('scenario-02-banyo-legal.json', ev);
    console.log(
      JSON.stringify(
        {
          result: ev.result,
          delta: ev.delta,
          legalShown: ev.legalShown,
          notes: ev.notes.slice(-12),
          error: ev.error,
        },
        null,
        2,
      ),
    );
    if (ev.result !== 'PASS') process.exit(1);
  }
}

main();
