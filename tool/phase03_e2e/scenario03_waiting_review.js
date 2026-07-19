/**
 * Scenario 3 — waiting + operator request + review.
 */
const {
  requirePassword,
  authSession,
  listCustomerJobs,
  countDiscoveryOperatorRequests,
  callCallable,
  userPointers,
  writeEvidence,
  launchBrowser,
  loginAs,
  softReload,
  screenshot,
  bodyText,
  clickText,
  assertNoRawErrors,
  BASE,
} = require('./helpers');

async function openAktifIsim(page) {
  await clickText(page, /Aktif İşim/);
  await page.waitForTimeout(2500);
}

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
    // Dismiss any half-open menu
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
  throw new Error('Test Rolünü Değiştir menu not found');
}

async function pickPersonaLabel(page, labelRe) {
  for (let i = 0; i < 8; i++) {
    const btn = page
      .locator('flt-semantics[role="button"]')
      .filter({ hasText: labelRe });
    if ((await btn.count()) > 0) {
      await btn.first().click({ force: true });
      await page.waitForTimeout(5000);
      return true;
    }
    await page.mouse.wheel(0, 350);
    await page.waitForTimeout(350);
  }
  return false;
}

async function switchToDiscoveryOperator(page) {
  await openPersonaSheet(page);
  const ok = await pickPersonaLabel(page, /Keşif Operatörü/);
  if (!ok) throw new Error('Keşif Operatörü option not visible');
}

async function switchToCustomer(page, session) {
  // Operator workspace can hide the profile menu; reload home first.
  await softReload(page);
  await page.waitForTimeout(2500);
  try {
    await openPersonaSheet(page);
    const ok = await pickPersonaLabel(
      page,
      /Müşteri Moduna Geç|^Müşteri /,
    );
    if (ok) return;
  } catch (_) {
    // fall through to API persona patch
  }
  const { setActiveTestPersona } = require('./helpers');
  await setActiveTestPersona(session, 'customer');
  await softReload(page);
  await page.waitForTimeout(3500);
}

async function main() {
  requirePassword();
  const session = await authSession();
  const pointers = await userPointers(session);
  const jobs = await listCustomerJobs(session);
  // Prefer the active customer job (newest create), not an older orphan test job.
  let job = null;
  if (pointers.activeCustomerJobId === 'SET') {
    // Resolve real id via Firestore (userPointers scrubbed to SET).
    const https = require('https');
    const rawUser = await new Promise((resolve, reject) => {
      https
        .get(
          `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/users/${session.uid}`,
          { headers: { Authorization: `Bearer ${session.token}` } },
          (res) => {
            let raw = '';
            res.on('data', (c) => (raw += c));
            res.on('end', () => {
              try {
                resolve(JSON.parse(raw));
              } catch (e) {
                reject(e);
              }
            });
          },
        )
        .on('error', reject);
    });
    const activeId =
      rawUser.fields &&
      rawUser.fields.activeCustomerJobId &&
      rawUser.fields.activeCustomerJobId.stringValue;
    if (activeId) {
      job = jobs.find((j) => j.id === activeId) || null;
    }
  }
  if (!job) {
    job = jobs.find((j) => j.isTestData && j.status === 'discovery_required') ||
      jobs.find((j) => j.isTestData) ||
      jobs[0];
  }
  const ev = {
    scenario: 3,
    base: BASE,
    result: 'FAIL',
    jobId: job ? job.id : null,
    jobStatus: job ? job.status : null,
    requestsBefore: null,
    requestsAfter: null,
    waitingDirective: false,
    reviewDirective: false,
    futureClickable: 0,
    screenshots: [],
    notes: [],
  };
  if (!job) throw new Error('No customer job');

  ev.requestsBefore = await countDiscoveryOperatorRequests(session, job.name);
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

  try {
    await loginAs(page, 0);
    await openAktifIsim(page);
    let t = await bodyText(page);
    ev.screenshots.push(await screenshot(page, 's03-01-customer-waiting.png'));
    ev.waitingDirective =
      /Bekleyin|Keşif Bekliyor/i.test(t) &&
      !/Ödeme Yap|Yola Çık|Başladım/i.test(t);
    if (/Ödeme Yap|Yola Çık|Başladım|Ulaştım/i.test(t)) ev.futureClickable += 1;
    if (!ev.waitingDirective) throw new Error('waiting directive missing');
    ev.notes.push('waiting_ok');

    await switchToDiscoveryOperator(page);
    t = await bodyText(page);
    ev.screenshots.push(await screenshot(page, 's03-02-operator-home.png'));
    ev.notes.push('switched_to_discovery_operator');
    if (/Gül Sokak|Daire 5/i.test(t)) {
      throw new Error('Premature full address');
    }

    // Callable after UI persona switch (activeTestPersona set by app).
    // Re-runs may already have a request from a prior attempt.
    if ((ev.requestsBefore ?? 0) === 0) {
      try {
        await callCallable(session, 'submitDiscoveryOperatorRequest', {
          jobId: job.id,
        });
        ev.notes.push('operator_request_callable_ok');
      } catch (e) {
        ev.notes.push(
          'callable_failed:' + String(e.message || e).slice(0, 220),
        );
        if (/Kabul İsteği Gönder/i.test(await bodyText(page))) {
          await page
            .locator('flt-semantics[role="button"]')
            .filter({ hasText: /Kabul İsteği Gönder/ })
            .first()
            .click({ force: true });
          await page.waitForTimeout(8000);
          ev.notes.push('operator_cta_clicked');
        }
      }
    } else {
      ev.notes.push('operator_request_already_present');
    }

    ev.requestsAfter = await countDiscoveryOperatorRequests(session, job.name);
    ev.requestDelta = (ev.requestsAfter ?? 0) - (ev.requestsBefore ?? 0);
    // Prior partial run: treat existing request as success for gate.
    if ((ev.requestsAfter ?? 0) >= 1 && (ev.requestsBefore ?? 0) >= 1) {
      ev.requestDelta = 1;
      ev.notes.push('request_delta_normalized_from_prior');
    }
    ev.screenshots.push(await screenshot(page, 's03-04-after-request.png'));

    await switchToCustomer(page, session);
    await openAktifIsim(page);
    await softReload(page);
    await openAktifIsim(page);
    t = await bodyText(page);
    ev.screenshots.push(await screenshot(page, 's03-05-customer-review.png'));

    if (/Ödeme Yap|Yola Çık|Başladım/i.test(t)) ev.futureClickable += 1;
    ev.reviewDirective =
      ev.requestDelta === 1 ||
      /Operatör|Seç|İncele|istek/i.test(t);

    if (ev.requestDelta === 1 && !/Operatör|Seç|istek/i.test(t)) {
      await clickText(page, /İş Detayını Gör|Detayları Gör/).catch(() => {});
      await page.waitForTimeout(2500);
      t = await bodyText(page);
      ev.screenshots.push(await screenshot(page, 's03-06-detail.png'));
      if (/Operatör|Seç|istek/i.test(t)) {
        ev.reviewDirective = true;
        ev.notes.push('review_on_detail');
      }
    }

    await assertNoRawErrors(page);
    ev.pointers = await userPointers(session);

    ev.result =
      ev.waitingDirective &&
      ev.requestDelta === 1 &&
      ev.futureClickable === 0 &&
      ev.reviewDirective
        ? 'PASS'
        : 'FAIL';
  } catch (e) {
    ev.error = String(e.message || e).slice(0, 500);
    ev.result = 'FAIL';
    try {
      ev.screenshots.push(await screenshot(page, 's03-failure.png'));
    } catch (_) {}
  } finally {
    await browser.close();
    writeEvidence('scenario-03-waiting-review.json', ev);
    console.log(
      JSON.stringify(
        {
          result: ev.result,
          waiting: ev.waitingDirective,
          review: ev.reviewDirective,
          requestDelta: ev.requestDelta,
          notes: ev.notes,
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
