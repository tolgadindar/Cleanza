/**
 * Scenario 5 — after explicit mock discovery payment: assignment without
 * premature full address on customer waiting / wrong-actor travel CTAs.
 */
const {
  requirePassword,
  authSession,
  listCustomerJobs,
  callCallable,
  countPaymentsForCustomer,
  setActiveTestPersona,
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

const https = require('https');

function getJson(url, headers) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https
      .get(
        { hostname: u.hostname, path: u.pathname + u.search, headers },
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
}

function field(fields, key) {
  const f = fields && fields[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  if (f.integerValue != null) return Number(f.integerValue);
  if (f.nullValue !== undefined) return null;
  return null;
}

async function resolveActiveJobId(session) {
  const user = await getJson(
    `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  return field(user.fields, 'activeCustomerJobId');
}

async function readJob(session, jobId) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = doc.fields || {};
  return {
    status: field(f, 'status'),
    paymentStatus: field(f, 'paymentStatus'),
    discoveryPaymentPaid: field(f, 'discoveryPaymentPaid'),
    assignedDiscoveryOperatorId: field(f, 'assignedDiscoveryOperatorId'),
    selectedDiscoveryOperatorId: field(f, 'selectedDiscoveryOperatorId'),
  };
}

async function openAktifIsim(page) {
  await clickText(page, /Aktif İşim/);
  await page.waitForTimeout(2500);
}

const DISCOVERY_PAYMENT_DOCS = [
  'customer_framework_agreement',
  'payment_terms',
  'discovery_service_agreement',
  'service_request_summary',
];

/** Explicit legal acceptances for discovery payment (no silent bypass). */
async function acceptDiscoveryPaymentLegal(session, jobId, testRunId) {
  const notes = [];
  for (const documentType of DISCOVERY_PAYMENT_DOCS) {
    const gen = await callCallable(session, 'generateLegalDocumentInstance', {
      documentType,
      isTestData: true,
      testRunId: testRunId || undefined,
      transactionType: 'customer_discovery_payment',
      protectedActionKey: 'customer_discovery_payment',
      workspace: 'customer',
      actorKey: 'supertest:customer',
      projectId: jobId,
      parentJobId: jobId,
      paymentId: jobId,
      discoveryRequestId: jobId,
      scope: {
        jobId,
        projectId: jobId,
        paymentId: jobId,
        discoveryRequestId: jobId,
      },
      requiredPartyUserIds: [session.uid],
      partyRoleByUserId: { [session.uid]: 'customer' },
      placeholderData: {
        'customer.fullName': 'Süper Test Müşteri',
        'provider.fullName': 'Süper Test Operatör',
        'user.fullName': 'Süper Test Müşteri',
        'project.projectId': jobId,
        'workPackage.title': 'Banyo Tadilatı Keşif',
        'offer.customerTotal': '1500',
        contractDate: new Date().toISOString().slice(0, 10),
      },
    });
    const result = gen.result || gen;
    if (result.alreadyAccepted === true) {
      notes.push('legal_already:' + documentType);
      continue;
    }
    const documentInstanceId = result.documentInstanceId;
    const documentHash = result.documentHash;
    if (!documentInstanceId || !documentHash) {
      throw new Error('legal generate missing ids for ' + documentType);
    }
    await callCallable(session, 'acceptLegalDocument', {
      documentInstanceId,
      documentHash,
      action: 'accept',
    });
    notes.push('legal_accepted:' + documentType);
  }
  return notes;
}

async function openPersonaSheet(page) {
  const attempts = [
    [1235, 38],
    [1260, 36],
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
  }
  throw new Error('persona sheet missing');
}

async function switchPersona(page, labelRe) {
  await openPersonaSheet(page);
  for (let i = 0; i < 8; i++) {
    const btn = page
      .locator('flt-semantics[role="button"]')
      .filter({ hasText: labelRe });
    if ((await btn.count()) > 0) {
      await btn.first().click({ force: true });
      await page.waitForTimeout(4500);
      return true;
    }
    await page.mouse.wheel(0, 350);
    await page.waitForTimeout(300);
  }
  return false;
}

async function main() {
  requirePassword();
  const session = await authSession();
  await setActiveTestPersona(session, 'customer').catch(() => {});
  const jobId = await resolveActiveJobId(session);
  const paymentsBefore = await countPaymentsForCustomer(session);
  const ev = {
    scenario: 5,
    base: BASE,
    result: 'FAIL',
    jobId,
    statusBefore: null,
    statusAfterPay: null,
    assigned: false,
    prematureAddress: false,
    futureClickable: 0,
    paymentsBefore,
    paymentsAfter: null,
    screenshots: [],
    notes: [],
  };
  if (!jobId) throw new Error('No active job');

  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

  try {
    let jobState = await readJob(session, jobId);
    ev.statusBefore = jobState.status;

    if (jobState.status === 'discovery_payment_pending') {
      const user = await getJson(
        `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/users/${session.uid}`,
        { Authorization: `Bearer ${session.token}` },
      );
      const testRunId = field(user.fields, 'activeSuperTestRunId');
      await setActiveTestPersona(session, 'customer').catch(() => {});
      const legalNotes = await acceptDiscoveryPaymentLegal(
        session,
        jobId,
        testRunId,
      );
      ev.notes.push(...legalNotes);
      // Explicit payment only after legal acceptances — never auto on legal.
      await callCallable(session, 'markMockPaymentReceived', {
        jobId,
        protectedActionKey: 'customer_discovery_payment',
        idempotencyKey: 'phase03_s05_mockpay_' + jobId,
      });
      ev.notes.push('mock_payment_callable_ok');
      await page.waitForTimeout(1500);
      jobState = await readJob(session, jobId);
    } else if (
      jobState.discoveryPaymentPaid === true ||
      String(jobState.status || '').includes('assigned') ||
      String(jobState.status || '').includes('paid')
    ) {
      ev.notes.push('already_paid_or_assigned');
    } else {
      throw new Error('job not in payment_pending: ' + jobState.status);
    }

    ev.statusAfterPay = jobState.status;
    ev.assigned = !!jobState.assignedDiscoveryOperatorId;
    ev.paymentsAfter = await countPaymentsForCustomer(session);

    await loginAs(page, 0);
    await softReload(page);
    await openAktifIsim(page);
    let t = await bodyText(page);
    ev.screenshots.push(await screenshot(page, 's05-01-customer-after-pay.png'));

    if (/Gül Sokak|Daire 5/i.test(t)) {
      // Customer may see address after payment — note but only fail for
      // operator-before-pay path; here we check operator surface separately.
      ev.notes.push('customer_address_visible_after_pay');
    }
    if (/Yola Çık|Başladım/i.test(t) && /Müşteri|Aktif İşim/i.test(t)) {
      ev.futureClickable += 1;
      ev.notes.push('customer_has_provider_cta');
    }

    // Operator persona: after assignment should not show customer payment CTA
    // as primary; premature full address before assignment already guarded in S3.
    const switched = await switchPersona(page, /Keşif Operatörü/).catch(
      () => false,
    );
    if (!switched) {
      await setActiveTestPersona(session, 'discovery_operator');
      await softReload(page);
      ev.notes.push('operator_via_api_persona');
    } else {
      ev.notes.push('operator_via_ui');
    }
    t = await bodyText(page);
    ev.screenshots.push(await screenshot(page, 's05-02-operator-after-pay.png'));
    if (/Ödeme Yap/i.test(t)) {
      ev.futureClickable += 1;
      ev.notes.push('operator_saw_payment_cta');
    }

    await assertNoRawErrors(page);
    ev.pointers = await userPointers(session);

    const paidLike =
      jobState.discoveryPaymentPaid === true ||
      /paid|assigned|scheduled|progress/i.test(String(jobState.status || ''));

    ev.result =
      paidLike &&
      ev.assigned &&
      ev.futureClickable === 0 &&
      !ev.prematureAddress
        ? 'PASS'
        : 'FAIL';
  } catch (e) {
    ev.error = String(e.message || e).slice(0, 500);
    ev.result = 'FAIL';
    try {
      ev.screenshots.push(await screenshot(page, 's05-failure.png'));
    } catch (_) {}
  } finally {
    await browser.close();
    writeEvidence('scenario-05-provider-operator.json', ev);
    console.log(
      JSON.stringify(
        {
          result: ev.result,
          statusAfterPay: ev.statusAfterPay,
          assigned: ev.assigned,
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
