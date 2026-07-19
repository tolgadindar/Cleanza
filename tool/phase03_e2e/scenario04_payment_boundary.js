/**
 * Scenario 4 — legal/payment boundary after operator selection.
 * Expect: payment directive explicit; no auto-payment; no future travel CTAs.
 */
const {
  requirePassword,
  authSession,
  listCustomerJobs,
  callCallable,
  userPointers,
  setActiveTestPersona,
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

async function resolveActiveJob(session, jobs) {
  const user = await getJson(
    `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const activeId = field(user.fields, 'activeCustomerJobId');
  return (
    jobs.find((j) => j.id === activeId) ||
    jobs.find((j) => j.isTestData) ||
    jobs[0]
  );
}

async function listOperatorRequestIds(session, jobId) {
  const sub = await getJson(
    `https://firestore.googleapis.com/v1/projects/cleanza-d4662/databases/(default)/documents/jobs/${jobId}/discoveryOperatorRequests`,
    { Authorization: `Bearer ${session.token}` },
  ).catch(() => ({ documents: [] }));
  return (sub.documents || []).map((d) => d.name.split('/').pop());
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
    selectedDiscoveryOperatorId: field(f, 'selectedDiscoveryOperatorId'),
  };
}

async function openAktifIsim(page) {
  await clickText(page, /Aktif İşim/);
  await page.waitForTimeout(2500);
}

async function main() {
  requirePassword();
  const session = await authSession();
  await setActiveTestPersona(session, 'customer').catch(() => {});
  const jobs = await listCustomerJobs(session);
  const job = await resolveActiveJob(session, jobs);
  const paymentsBefore = await require('./helpers').countPaymentsForCustomer(
    session,
  );
  const ev = {
    scenario: 4,
    base: BASE,
    result: 'FAIL',
    jobId: job ? job.id : null,
    statusBefore: job ? job.status : null,
    statusAfterSelect: null,
    paymentDirective: false,
    autoPayment: false,
    futureClickable: 0,
    legalSideEffects: 0,
    paymentsBefore,
    paymentsAfter: null,
    screenshots: [],
    notes: [],
  };
  if (!job) throw new Error('No customer job');

  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

  try {
    let jobState = await readJob(session, job.id);
    if (jobState.status !== 'discovery_payment_pending') {
      const ops = await listOperatorRequestIds(session, job.id);
      if (!ops.length) throw new Error('No operator requests to select');
      const sel = await callCallable(session, 'selectDiscoveryOperator', {
        jobId: job.id,
        operatorId: ops[0],
      });
      ev.notes.push('select_ok:' + JSON.stringify(sel.result || sel).slice(0, 120));
      jobState = await readJob(session, job.id);
    } else {
      ev.notes.push('already_payment_pending');
    }
    ev.statusAfterSelect = jobState.status;

    if (jobState.status !== 'discovery_payment_pending') {
      throw new Error('expected discovery_payment_pending got ' + jobState.status);
    }

    await loginAs(page, 0);
    await softReload(page);
    await openAktifIsim(page);
    let t = await bodyText(page);
    ev.screenshots.push(await screenshot(page, 's04-01-payment-surface.png'));

    ev.paymentDirective =
      /Ödeme Yap|Keşif Ödemesine Geç|Ödemeyi başlat|Ödeme/i.test(t) &&
      !/Yola Çık|Başladım|Ulaştım/i.test(t);
    if (/Yola Çık|Başladım|Ulaştım/i.test(t)) ev.futureClickable += 1;

    // Legal acceptance must not auto-mark payment.
    if (jobState.discoveryPaymentPaid === true || jobState.paymentStatus === 'paid') {
      ev.autoPayment = true;
      ev.legalSideEffects += 1;
    }

    ev.paymentsAfter = await require('./helpers').countPaymentsForCustomer(
      session,
    );
    if (ev.paymentsAfter > ev.paymentsBefore) {
      // Selection alone must not create a payment record.
      ev.autoPayment = true;
      ev.notes.push('payment_count_increased_without_explicit_pay');
    }

    await assertNoRawErrors(page);
    ev.pointers = await userPointers(session);

    ev.result =
      ev.statusAfterSelect === 'discovery_payment_pending' &&
      ev.paymentDirective &&
      !ev.autoPayment &&
      ev.futureClickable === 0 &&
      ev.legalSideEffects === 0
        ? 'PASS'
        : 'FAIL';
  } catch (e) {
    ev.error = String(e.message || e).slice(0, 500);
    ev.result = 'FAIL';
    try {
      ev.screenshots.push(await screenshot(page, 's04-failure.png'));
    } catch (_) {}
  } finally {
    await browser.close();
    writeEvidence('scenario-04-payment-boundary.json', ev);
    console.log(
      JSON.stringify(
        {
          result: ev.result,
          statusAfterSelect: ev.statusAfterSelect,
          paymentDirective: ev.paymentDirective,
          autoPayment: ev.autoPayment,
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
