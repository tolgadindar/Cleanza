import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { jobStepNotices } from '../notifications/job_status_notice';
import { paymentReturnPage } from '../payments/iyzico_callback';
import { SETTLED_PAYMENT_STATES } from '../payments/iyzico_checkout';
import * as allFunctions from '../index';
import { isCancelledJobStatus, isLatePaymentForCancelledJob } from './job_cancelled_statuses';
import { newestPayment } from './job_invoice';
import { jobOtpSms } from './job_otp_delivery';
import { smsCodeIsDeliveryAcceptance } from './product_order_core';

const read = (path: string) => readFileSync(join(__dirname, '..', '..', 'src', path), 'utf8');

/** Secrets a deployed function can actually read at run time. */
function boundSecrets(name: string): string[] {
  const fn = (allFunctions as Record<string, any>)[name];
  assert.ok(fn, `${name} is not exported`);
  return (fn.__endpoint?.secretEnvironmentVariables ?? []).map((s: { key: string }) => s.key);
}

describe('functions that move money or send SMS can read their keys', () => {
  for (const name of ['confirmJobOtp', 'adminForceCompleteJob', 'createIyzicoCheckoutSession']) {
    it(`${name}: iyzico and SMS`, () => {
      const keys = boundSecrets(name);
      for (const key of ['IYZICO_API_KEY', 'IYZICO_SECRET_KEY', 'SMS_API_KEY', 'SMTP_PASS']) {
        assert.ok(keys.includes(key), `${name} misses ${key}`);
      }
    });
  }
  for (const name of ['acceptOfferForJob', 'submitCustomerSupportCase', 'onJobStatusUpdated']) {
    it(`${name}: SMS and e-mail`, () => {
      const keys = boundSecrets(name);
      for (const key of ['SMS_API_KEY', 'SMTP_PASS']) assert.ok(keys.includes(key), `${name} misses ${key}`);
    });
  }

  it('the payout is awaited, not left running after the response', () => {
    for (const path of ['payments/confirm_job_otp.ts', 'marketplace/phase10_closure.ts']) {
      assert.match(read(path), /await autoReleaseIyzicoPaymentForJob\(jobId\)/);
      assert.doesNotMatch(read(path), /void autoReleaseIyzicoPaymentForJob/);
    }
  });
});

describe('a service job can be closed with the code the usta types', () => {
  const usta = { isProductOrder: false, actorIsProvider: true, actorIsCustomer: false, matchedSmsCode: true };

  it('counts as acceptance once the customer approved the work in the app', () => {
    assert.equal(smsCodeIsDeliveryAcceptance({ ...usta, customerApprovedWork: true }), true);
  });

  it('never without the approval, with a wrong or test code, or for the customer alone', () => {
    assert.equal(smsCodeIsDeliveryAcceptance(usta), false);
    assert.equal(smsCodeIsDeliveryAcceptance({ ...usta, customerApprovedWork: true, matchedSmsCode: false }), false);
    assert.equal(smsCodeIsDeliveryAcceptance({ ...usta, customerApprovedWork: true, actorIsCustomer: true }), false);
    assert.equal(smsCodeIsDeliveryAcceptance({ ...usta, customerApprovedWork: true, actorIsProvider: false }), false);
  });

  it('the approval is read from the server-only review record, not from the job', () => {
    assert.match(read('marketplace/phase10_closure.ts'), /customerReviewRecorded: !reviewsSnap\.empty/);
    assert.match(read('payments/confirm_job_otp.ts'), /customerApprovedWork: gateCtx\.customerReviewRecorded/);
  });

  it('the SMS tells the customer to give the code to the usta and fits one message', () => {
    const sms = jobOtpSms('123456');
    assert.match(sms, /123456/);
    assert.match(sms, /ustaniza soyleyin/);
    assert.ok(sms.length <= 160);
  });

  it('arming the code never touches a job that is already closed', () => {
    const src = read('index.ts');
    assert.match(src, /if \(current\.status !== 'otp_pending'\) return;/);
  });
});

describe('a cancelled job stays cancelled and frees its usta', () => {
  it('a payment that arrives after the cancellation is a late one, a replay is not', () => {
    assert.equal(isLatePaymentForCancelledJob({ status: 'cancelled' }), true);
    assert.equal(isLatePaymentForCancelledJob({ status: 'cancelled', isPaid: true }), false);
    assert.equal(isLatePaymentForCancelledJob({ status: 'payment_pending' }), false);
    assert.equal(isLatePaymentForCancelledJob({ status: 'completed' }), false);
    assert.equal(isLatePaymentForCancelledJob(undefined), false);
    assert.equal(isCancelledJobStatus('Expired'), true);
  });

  it('the refund check comes before the job is marked paid, on both paths', () => {
    const src = read('payments/iyzico_callback.ts');
    const calls = src.match(/const late = await refundIfJobCancelled\(\);\s*if \(late\) return late;\s*if \(!\(await applyJobSideEffects\(\)\)\)/g);
    assert.equal(calls?.length, 2);
  });

  it('the page after a late payment never says the money is held', () => {
    assert.match(paymentReturnPage(false, 'cancelled_job_refunded'), /ödemeniz iade edildi/);
    assert.match(paymentReturnPage(false, 'cancelled_job_refund_failed'), /yeniden ödeme yapmayın/);
    assert.doesNotMatch(paymentReturnPage(false, 'cancelled_job_refunded'), /havuza alındı/);
    assert.match(paymentReturnPage(true, 'settled'), /havuza alındı/);
  });

  it('cancelling releases the usta and closes the accepted offer', () => {
    const src = read('marketplace/customer_job_cancellation.ts');
    assert.match(src, /releaseProviderFromJob\(providerId, jobId\)/);
    assert.match(src, /'in', \['pending', 'accepted'\]/);
    assert.match(read('marketplace/provider_job_lock.ts'), /activeJobId \?\? ''\) !== jobId\) continue;/);
  });

  it('nobody pays twice, and a customer cannot pull the money back while the work goes on', () => {
    assert.ok(SETTLED_PAYMENT_STATES.has('paid_held'));
    assert.ok(!SETTLED_PAYMENT_STATES.has('failed'));
    assert.match(read('payments/iyzico_reversal.ts'), /if \(!isCancelledJobStatus\(job\.status\)\) \{\s*throw/);
  });
});

describe('each step of a job is told to the other side', () => {
  const step = (from: string, to: string, extra: Record<string, unknown> = {}) =>
    jobStepNotices({ status: from }, { status: to, ...extra });

  it('customer: on the way, arrived, started, finished', () => {
    assert.equal(step('payment_received', 'provider_on_the_way')[0].to, 'customer');
    assert.equal(step('provider_on_the_way', 'provider_arrived')[0].to, 'customer');
    assert.equal(step('provider_arrived', 'work_started')[0].to, 'customer');
    const done = step('work_started', 'work_completed')[0];
    assert.equal(done.to, 'customer');
    assert.equal(done.inApp, true);
    assert.match(done.body, /onaylayın/);
  });

  it('usta: accepted, given by staff, paid, correction wanted, approved, cancelled', () => {
    assert.match(step('offer_received', 'payment_pending', { offerStatus: 'accepted' })[0].title, /Kabul/);
    const given = step('waiting_offers', 'payment_pending', { offerStatus: 'accepted', dispatchedToInternalTeam: true });
    assert.match(given[0].title, /Cleanza size bir iş verdi/);
    assert.equal(step('payment_pending', 'payment_received')[0].to, 'provider');
    assert.equal(step('work_completed', 'correction_required')[0].to, 'provider');
    assert.match(step('work_completed', 'otp_pending')[0].body, /6 haneli kodu/);
    assert.equal(step('payment_pending', 'cancelled')[0].to, 'provider');
  });

  it('says nothing twice, and product orders keep their own messages', () => {
    assert.deepEqual(step('work_started', 'work_started'), []);
    assert.deepEqual(step('customer_cancelled', 'cancelled'), []);
    assert.deepEqual(step('waiting_offers', 'payment_pending', { jobKind: 'product_install', offerStatus: 'accepted' }), []);
    assert.ok(!step('payment_pending', 'cancelled', { jobKind: 'product_install' })[0].inApp);
  });
});

it('the invoice uses the newest payment record of the job', () => {
  const doc = (id: string, ms?: number) => ({
    id,
    data: () => (ms === undefined ? {} : { updatedAt: { toMillis: () => ms } }) as FirebaseFirestore.DocumentData,
  });
  assert.equal(newestPayment([doc('old', 1), doc('new', 5), doc('none')]).id, 'new');
  assert.equal(newestPayment([doc('only')]).id, 'only');
});
