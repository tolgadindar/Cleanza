"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const payment_verification_1 = require("./payment_verification");
const jobId = 'job-a';
const offerId = 'offer-a';
const providerId = 'provider-a';
const paymentId = `iyz_${jobId}_${offerId}`;
function baseJob(overrides = {}) {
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
function basePayment(overrides = {}) {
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
(0, node_test_1.default)('payment id containing another job id is rejected when payment jobId mismatches', () => {
    const deceptiveId = `iyz_${jobId}_other-offer-but-job-b`;
    strict_1.default.throws(() => (0, payment_verification_1.validatePaymentRecordForJob)({
        paymentId: deceptiveId,
        payment: basePayment({ jobId: 'job-b' }),
        jobId,
        job: baseJob({ paymentIntentId: deceptiveId }),
        purpose: 'display',
    }));
});
(0, node_test_1.default)('correct payment id with incorrect jobId is rejected', () => {
    strict_1.default.throws(() => (0, payment_verification_1.validatePaymentRecordForJob)({
        paymentId,
        payment: basePayment({ jobId: 'other-job' }),
        jobId,
        job: baseJob(),
        purpose: 'display',
    }));
});
(0, node_test_1.default)('correct job but incorrect offerId is rejected', () => {
    strict_1.default.throws(() => (0, payment_verification_1.validatePaymentRecordForJob)({
        paymentId,
        payment: basePayment({ offerId: 'other-offer' }),
        jobId,
        job: baseJob(),
        purpose: 'display',
    }));
});
(0, node_test_1.default)('missing payment record fields are rejected', () => {
    strict_1.default.throws(() => (0, payment_verification_1.validatePaymentRecordForJob)({
        paymentId,
        payment: {},
        jobId,
        job: baseJob(),
        purpose: 'display',
    }));
});
(0, node_test_1.default)('incompatible payment state is rejected for release', () => {
    strict_1.default.throws(() => (0, payment_verification_1.validatePaymentRecordForJob)({
        paymentId,
        payment: basePayment({ state: 'fraud_review' }),
        jobId,
        job: baseJob(),
        purpose: 'release',
    }));
});
(0, node_test_1.default)('unassigned provider cannot release', () => {
    strict_1.default.throws(() => (0, payment_verification_1.assertProviderReleaseActor)(baseJob(), basePayment(), 'other-provider'));
});
(0, node_test_1.default)('assigned provider cannot release before OTP and job closure', () => {
    strict_1.default.throws(() => (0, payment_verification_1.assertJobClosureForRelease)(baseJob({ completedAt: null, status: 'active', otpConfirmed: false }), true, false));
    strict_1.default.throws(() => (0, payment_verification_1.assertJobClosureForRelease)(baseJob({ paymentStage: 'dispute' }), true, false));
    strict_1.default.throws(() => (0, payment_verification_1.assertJobClosureForRelease)(baseJob(), true, true));
});
(0, node_test_1.default)('assigned provider release allowed after closure gates pass', () => {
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
(0, node_test_1.default)('fraud review and dispute block release', () => {
    strict_1.default.throws(() => (0, payment_verification_1.validatePaymentRecordForJob)({
        paymentId,
        payment: basePayment({ state: 'fraud_review' }),
        jobId,
        job: baseJob(),
        purpose: 'release',
    }));
    strict_1.default.throws(() => (0, payment_verification_1.assertJobClosureForRelease)(baseJob({ paymentStage: 'dispute' }), true, false));
});
