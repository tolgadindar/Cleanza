"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = __importDefault(require("node:test"));
const payment_verification_1 = require("./payment_verification");
const jobId = 'job-a';
const offerId = 'offer-a';
const providerId = 'provider-a';
const customerId = 'customer-a';
const paymentId = `iyz_${jobId}_${offerId}`;
function baseJob(overrides = {}) {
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
function basePayment(overrides = {}) {
    return {
        provider: 'iyzico',
        jobId,
        offerId,
        providerId,
        state: 'paid_held',
        ...overrides,
    };
}
(0, node_test_1.default)('customer cannot call provider release', () => {
    strict_1.default.throws(() => (0, payment_verification_1.assertProviderReleaseActor)(baseJob(), basePayment(), customerId), (error) => error instanceof payment_verification_1.PaymentVerificationError &&
        error.code === 'PROVIDER_NOT_ASSIGNED');
});
(0, node_test_1.default)('unassigned provider cannot release', () => {
    strict_1.default.throws(() => (0, payment_verification_1.assertProviderReleaseActor)(baseJob(), basePayment(), 'other-provider'));
});
(0, node_test_1.default)('assigned provider cannot release before OTP and job closure', () => {
    strict_1.default.throws(() => (0, payment_verification_1.assertJobClosureForRelease)(baseJob({ completedAt: null, status: 'active', otpConfirmed: false }), true, false));
});
(0, node_test_1.default)('assigned provider can request release after closure gates pass', () => {
    strict_1.default.doesNotThrow(() => (0, payment_verification_1.assertJobClosureForRelease)(baseJob(), true, false));
    strict_1.default.doesNotThrow(() => (0, payment_verification_1.validatePaymentRecordForJob)({
        paymentId,
        payment: basePayment(),
        jobId,
        job: baseJob(),
        purpose: 'release',
    }));
});
(0, node_test_1.default)('duplicate release request is idempotent at validation layer', () => {
    strict_1.default.throws(() => (0, payment_verification_1.validatePaymentRecordForJob)({
        paymentId,
        payment: basePayment({ state: 'provider_release_approved' }),
        jobId,
        job: baseJob({ paymentState: 'provider_release_approved' }),
        purpose: 'release',
    }));
});
(0, node_test_1.default)('refund cancellation fraud review and dispute block release', () => {
    for (const state of ['fraud_review', 'cancelled', 'refunded']) {
        strict_1.default.throws(() => (0, payment_verification_1.validatePaymentRecordForJob)({
            paymentId,
            payment: basePayment({ state }),
            jobId,
            job: baseJob(),
            purpose: 'release',
        }));
    }
    strict_1.default.throws(() => (0, payment_verification_1.assertJobClosureForRelease)(baseJob({ paymentStage: 'dispute' }), true, false));
});
(0, node_test_1.default)('P0: a real (non-test) payout release uses live finance ownership, not the sandbox-only isolation check', () => {
    const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'payments', 'iyzico_release.ts'), 'utf8');
    strict_1.default.match(src, /if \(payment\.isTestData === true\) \{\s*assertPrivateFinanceIsolation/);
    strict_1.default.match(src, /\} else \{\s*assertLiveFinanceOwnership\(finance\.data\(\) \?\? \{\}, actorUid\)/);
});
