import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertJobClosureForRelease,
  assertProviderReleaseActor,
  PaymentVerificationError,
  validatePaymentRecordForJob,
} from './payment_verification';

const jobId = 'job-a';
const offerId = 'offer-a';
const providerId = 'provider-a';
const customerId = 'customer-a';
const paymentId = `iyz_${jobId}_${offerId}`;

function baseJob(overrides: Record<string, unknown> = {}) {
  return {
    paymentProvider: 'iyzico',
    paymentIntentId: paymentId,
    acceptedOfferId: offerId,
    acceptedProviderId: providerId,
    customerId,
    status: 'completed',
    completedAt: new Date(),
    otpConfirmed: true,
    paymentStage: 'releaseable',
    ...overrides,
  };
}

function basePayment(overrides: Record<string, unknown> = {}) {
  return {
    provider: 'iyzico',
    jobId,
    offerId,
    providerId,
    state: 'paid_held',
    ...overrides,
  };
}

test('customer cannot call provider release', () => {
  assert.throws(
    () => assertProviderReleaseActor(baseJob(), basePayment(), customerId),
    (error: unknown) =>
      error instanceof PaymentVerificationError &&
      error.code === 'PROVIDER_NOT_ASSIGNED',
  );
});

test('unassigned provider cannot release', () => {
  assert.throws(() =>
    assertProviderReleaseActor(baseJob(), basePayment(), 'other-provider'),
  );
});

test('assigned provider cannot release before OTP and job closure', () => {
  assert.throws(() =>
    assertJobClosureForRelease(
      baseJob({ completedAt: null, status: 'active', otpConfirmed: false }),
      true,
      false,
    ),
  );
});

test('assigned provider can request release after closure gates pass', () => {
  assert.doesNotThrow(() =>
    assertJobClosureForRelease(baseJob(), true, false),
  );
  assert.doesNotThrow(() =>
    validatePaymentRecordForJob({
      paymentId,
      payment: basePayment(),
      jobId,
      job: baseJob(),
      purpose: 'release',
    }),
  );
});

test('duplicate release request is idempotent at validation layer', () => {
  assert.throws(() =>
    validatePaymentRecordForJob({
      paymentId,
      payment: basePayment({ state: 'provider_release_approved' }),
      jobId,
      job: baseJob({ paymentState: 'provider_release_approved' }),
      purpose: 'release',
    }),
  );
});

test('refund cancellation fraud review and dispute block release', () => {
  for (const state of ['fraud_review', 'cancelled', 'refunded']) {
    assert.throws(() =>
      validatePaymentRecordForJob({
        paymentId,
        payment: basePayment({ state }),
        jobId,
        job: baseJob(),
        purpose: 'release',
      }),
    );
  }
  assert.throws(() =>
    assertJobClosureForRelease(baseJob({ paymentStage: 'dispute' }), true, false),
  );
});
