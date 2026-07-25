"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const phase12_domain_1 = require("./phase12_domain");
(0, node_test_1.default)('money is decimal-safe and equation enforced', () => {
    strict_1.default.equal((0, phase12_domain_1.moneyToMinor)('5900.10'), 590010);
    strict_1.default.doesNotThrow(() => (0, phase12_domain_1.assertMoneyEquation)(590010, 90010, 500000));
    strict_1.default.throws(() => (0, phase12_domain_1.assertMoneyEquation)(590010, 90011, 500000));
    strict_1.default.throws(() => (0, phase12_domain_1.moneyToMinor)(1.234));
});
(0, node_test_1.default)('fraud states map without releasing funds', () => {
    strict_1.default.equal((0, phase12_domain_1.mapVerifiedState)({ status: 'success', paymentStatus: 'SUCCESS', fraudStatus: 1 }), 'paid_held');
    strict_1.default.equal((0, phase12_domain_1.mapVerifiedState)({ status: 'success', paymentStatus: 'SUCCESS', fraudStatus: 0 }), 'fraud_review');
    strict_1.default.equal((0, phase12_domain_1.mapVerifiedState)({ status: 'success', paymentStatus: 'SUCCESS', fraudStatus: -1 }), 'failed');
});
(0, node_test_1.default)('refund and cancellation are owner-only and blocked after release', () => {
    strict_1.default.doesNotThrow(() => (0, phase12_domain_1.assertReversalAllowed)('paid_held', true));
    strict_1.default.throws(() => (0, phase12_domain_1.assertReversalAllowed)('provider_release_approved', true));
    strict_1.default.throws(() => (0, phase12_domain_1.assertReversalAllowed)('paid_held', false));
});
(0, node_test_1.default)('sanitizer retains no full card or secret fields', () => {
    const result = (0, phase12_domain_1.sanitizeIyzicoResult)({ paymentId: 'p', cardNumber: '5526080000000006', apiKey: 'secret', lastFourDigits: '0006', itemTransactions: [{ paymentTransactionId: 'tx' }] });
    strict_1.default.equal(result.lastFourDigits, '0006');
    strict_1.default.equal(result.paymentTransactionId, 'tx');
    strict_1.default.equal('cardNumber' in result, false);
    strict_1.default.equal('apiKey' in result, false);
});
(0, node_test_1.default)('strict isolation requires all flags and matching run', () => {
    const valid = { isTestAccount: true, isSuperTestAccount: true, isTestData: true, testRunId: 'run' };
    strict_1.default.equal((0, phase12_domain_1.isStrictIsolatedTest)(valid, 'run'), true);
    strict_1.default.equal((0, phase12_domain_1.isStrictIsolatedTest)({ ...valid, isTestData: false }, 'run'), false);
    strict_1.default.equal((0, phase12_domain_1.isStrictIsolatedTest)(valid, 'other'), false);
});
(0, node_test_1.default)('retrieve validation rejects amount, basket, conversation and token cross-use', () => {
    const intent = { paymentIntentId: 'intent', grossMinor: 12000, providerAmountMinor: 10000 };
    const secret = { conversationId: 'conv', basketId: 'basket' };
    const valid = { status: 'success', paymentStatus: 'SUCCESS', fraudStatus: 1, conversationId: 'conv', basketId: 'basket', currency: 'TRY', price: '120.00', paidPrice: '120.00', itemTransactions: [{ itemId: 'intent', subMerchantPrice: '100.00', paymentTransactionId: 'tx' }] };
    strict_1.default.equal((0, phase12_domain_1.validateRetrievedPayment)(intent, secret, valid).paymentTransactionId, 'tx');
    for (const bad of [{ ...valid, basketId: 'other' }, { ...valid, price: '119.00' }, { ...valid, conversationId: 'other' }])
        strict_1.default.throws(() => (0, phase12_domain_1.validateRetrievedPayment)(intent, secret, bad));
});
(0, node_test_1.default)('payment job linkage is idempotent and rejects conflicting identities', () => {
    strict_1.default.equal((0, phase12_domain_1.resolvePaymentJobLinkage)({ paymentIntentId: 'iyz_job_offer', paymentProvider: 'iyzico', paymentState: 'paid_held' }, { paymentIntentId: 'iyz_job_offer', paymentState: 'paid_held' }), 'noop');
    strict_1.default.equal((0, phase12_domain_1.resolvePaymentJobLinkage)({}, { paymentIntentId: 'iyz_job_offer', paymentState: 'paid_held' }), 'apply');
    strict_1.default.throws(() => (0, phase12_domain_1.resolvePaymentJobLinkage)({ paymentIntentId: 'iyz_job_other', paymentProvider: 'iyzico' }, { paymentIntentId: 'iyz_job_offer', paymentState: 'paid_held' }));
    strict_1.default.throws(() => (0, phase12_domain_1.resolvePaymentJobLinkage)({ paymentProvider: 'paytr' }, { paymentIntentId: 'iyz_job_offer', paymentState: 'paid_held' }));
});
