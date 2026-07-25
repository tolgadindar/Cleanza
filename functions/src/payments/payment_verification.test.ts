import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertJobClosureForRelease,
  assertProviderReleaseActor,
  validatePaymentRecordForJob,
} from './payment_verification';

const jobId = 'job-a';
const offerId = 'offer-a';
const providerId = 'provider-a';
const paymentId = `iyz_${jobId}_${offerId}`;

function baseJob(overrides: Record<string, unknown> = {}) {
  return {
    paymentProvider: 'iyzico',
    paymentIntentId: paymentId,
    acceptedOfferId: offerId,
    acceptedProviderId: providerId,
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
    grossMinor: 12000,
    providerAmountMinor: 10000,
    ...overrides,
  };
}

test('payment id containing another job id is rejected when payment jobId mismatches', () => {
  const deceptiveId = `iyz_${jobId}_other-offer-but-job-b`;
  assert.throws(() =>
    validatePaymentRecordForJob({
      paymentId: deceptiveId,
      payment: basePayment({ jobId: 'job-b' }),
      jobId,
      job: baseJob({ paymentIntentId: deceptiveId }),
      purpose: 'display',
    }),
  );
});

test('correct payment id with incorrect jobId is rejected', () => {
  assert.throws(() =>
    validatePaymentRecordForJob({
      paymentId,
      payment: basePayment({ jobId: 'other-job' }),
      jobId,
      job: baseJob(),
      purpose: 'display',
    }),
  );
});

test('correct job but incorrect offerId is rejected', () => {
  assert.throws(() =>
    validatePaymentRecordForJob({
      paymentId,
      payment: basePayment({ offerId: 'other-offer' }),
      jobId,
      job: baseJob(),
      purpose: 'display',
    }),
  );
});

test('missing payment record fields are rejected', () => {
  assert.throws(() =>
    validatePaymentRecordForJob({
      paymentId,
      payment: {},
      jobId,
      job: baseJob(),
      purpose: 'display',
    }),
  );
});

test('incompatible payment state is rejected for release', () => {
  assert.throws(() =>
    validatePaymentRecordForJob({
      paymentId,
      payment: basePayment({ state: 'fraud_review' }),
      jobId,
      job: baseJob(),
      purpose: 'release',
    }),
  );
});

test('unassigned provider cannot release', () => {
  assert.throws(() =>
    assertProviderReleaseActor(baseJob(), basePayment(), 'other-provider'),
  );
});

test('assigned provider cannot release before OTP and job closure', () => {
  assert.throws(() =>
    assertJobClosureForRelease(baseJob({ completedAt: null, status: 'active', otpConfirmed: false }), true, false),
  );
  assert.throws(() =>
    assertJobClosureForRelease(baseJob({ paymentStage: 'dispute' }), true, false),
  );
  assert.throws(() => assertJobClosureForRelease(baseJob(), true, true));
});

test('assigned provider release allowed after closure gates pass', () => {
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

test('fraud review and dispute block release', () => {
  assert.throws(() =>
    validatePaymentRecordForJob({
      paymentId,
      payment: basePayment({ state: 'fraud_review' }),
      jobId,
      job: baseJob(),
      purpose: 'release',
    }),
  );
  assert.throws(() =>
    assertJobClosureForRelease(baseJob({ paymentStage: 'dispute' }), true, false),
  );
});
