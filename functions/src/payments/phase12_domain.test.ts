import assert from 'node:assert/strict';
import test from 'node:test';
import { assertMoneyEquation, assertReversalAllowed, isStrictIsolatedTest, mapVerifiedState, moneyToMinor, resolvePaymentJobLinkage, sanitizeIyzicoResult, validateRetrievedPayment } from './phase12_domain';

test('money is decimal-safe and equation enforced', () => {
  assert.equal(moneyToMinor('5900.10'), 590010);
  assert.doesNotThrow(() => assertMoneyEquation(590010, 90010, 500000));
  assert.throws(() => assertMoneyEquation(590010, 90011, 500000));
  assert.throws(() => moneyToMinor(1.234));
});

test('fraud states map without releasing funds', () => {
  assert.equal(mapVerifiedState({ status: 'success', paymentStatus: 'SUCCESS', fraudStatus: 1 }), 'paid_held');
  assert.equal(mapVerifiedState({ status: 'success', paymentStatus: 'SUCCESS', fraudStatus: 0 }), 'fraud_review');
  assert.equal(mapVerifiedState({ status: 'success', paymentStatus: 'SUCCESS', fraudStatus: -1 }), 'failed');
});

test('refund and cancellation are owner-only and blocked after release', () => {
  assert.doesNotThrow(() => assertReversalAllowed('paid_held', true));
  assert.throws(() => assertReversalAllowed('provider_release_approved', true));
  assert.throws(() => assertReversalAllowed('paid_held', false));
});

test('sanitizer retains no full card or secret fields', () => {
  const result = sanitizeIyzicoResult({ paymentId: 'p', cardNumber: '5526080000000006', apiKey: 'secret', lastFourDigits: '0006', itemTransactions: [{ paymentTransactionId: 'tx' }] });
  assert.equal(result.lastFourDigits, '0006');
  assert.equal(result.paymentTransactionId, 'tx');
  assert.equal('cardNumber' in result, false);
  assert.equal('apiKey' in result, false);
});

test('strict isolation requires all flags and matching run', () => {
  const valid = { isTestAccount: true, isSuperTestAccount: true, isTestData: true, testRunId: 'run' };
  assert.equal(isStrictIsolatedTest(valid, 'run'), true);
  assert.equal(isStrictIsolatedTest({ ...valid, isTestData: false }, 'run'), false);
  assert.equal(isStrictIsolatedTest(valid, 'other'), false);
});

test('retrieve validation rejects amount, basket, conversation and token cross-use', () => {
  const intent = { paymentIntentId: 'intent', grossMinor: 12000, providerAmountMinor: 10000 };
  const secret = { conversationId: 'conv', basketId: 'basket' };
  const valid = { status: 'success', paymentStatus: 'SUCCESS', fraudStatus: 1, conversationId: 'conv', basketId: 'basket', currency: 'TRY', price: '120.00', paidPrice: '120.00', itemTransactions: [{ itemId: 'intent', subMerchantPrice: '100.00', paymentTransactionId: 'tx' }] };
  assert.equal(validateRetrievedPayment(intent, secret, valid).paymentTransactionId, 'tx');
  for (const bad of [{ ...valid, basketId: 'other' }, { ...valid, price: '119.00' }, { ...valid, conversationId: 'other' }]) assert.throws(() => validateRetrievedPayment(intent, secret, bad));
});

test('payment job linkage is idempotent and rejects conflicting identities', () => {
  assert.equal(
    resolvePaymentJobLinkage(
      { paymentIntentId: 'iyz_job_offer', paymentProvider: 'iyzico', paymentState: 'paid_held' },
      { paymentIntentId: 'iyz_job_offer', paymentState: 'paid_held' },
    ),
    'noop',
  );
  assert.equal(
    resolvePaymentJobLinkage({}, { paymentIntentId: 'iyz_job_offer', paymentState: 'paid_held' }),
    'apply',
  );
  assert.throws(() =>
    resolvePaymentJobLinkage(
      { paymentIntentId: 'iyz_job_other', paymentProvider: 'iyzico' },
      { paymentIntentId: 'iyz_job_offer', paymentState: 'paid_held' },
    ),
  );
  assert.throws(() =>
    resolvePaymentJobLinkage(
      { paymentProvider: 'paytr' },
      { paymentIntentId: 'iyz_job_offer', paymentState: 'paid_held' },
    ),
  );
});
