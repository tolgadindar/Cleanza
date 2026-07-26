"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const phase10_closure_1 = require("./phase10_closure");
(0, node_test_1.describe)('Phase 10 evidence completeness', () => {
    (0, node_test_1.it)('denies missing before evidence', () => {
        const r = (0, phase10_closure_1.evaluateEvidenceComplete)({
            workflow: { afterMediaCompleted: true },
        });
        strict_1.default.equal(r.beforeOk, false);
        strict_1.default.equal(r.ok, false);
    });
    (0, node_test_1.it)('denies missing after evidence', () => {
        const r = (0, phase10_closure_1.evaluateEvidenceComplete)({
            hasBeforeEvidence: true,
        });
        strict_1.default.equal(r.afterOk, false);
        strict_1.default.equal(r.ok, false);
    });
    (0, node_test_1.it)('accepts stage docs', () => {
        const r = (0, phase10_closure_1.evaluateEvidenceComplete)({}, [
            { evidenceStage: 'before' },
            { evidenceStage: 'after' },
        ]);
        strict_1.default.equal(r.ok, true);
    });
});
(0, node_test_1.describe)('Phase 10 OTP eligibility', () => {
    const base = {
        actorUid: 'cust_1',
        actorIsCustomer: true,
        actorIsProvider: false,
        openCorrectionCount: 0,
        reviewApproved: true,
        blockingIncidentOpen: 0,
        evidenceDocs: [{ evidenceStage: 'before' }, { evidenceStage: 'after' }],
    };
    (0, node_test_1.it)('denies early OTP (work_completed)', () => {
        const r = (0, phase10_closure_1.evaluateOtpEligibilityPure)({
            ...base,
            job: { status: 'work_completed', isMockPayment: true },
        });
        strict_1.default.equal(r.code, 'WRONG_STATUS');
    });
    (0, node_test_1.it)('denies open correction', () => {
        const r = (0, phase10_closure_1.evaluateOtpEligibilityPure)({
            ...base,
            openCorrectionCount: 1,
            job: { status: 'otp_pending', isMockPayment: true },
        });
        strict_1.default.equal(r.code, 'OPEN_CORRECTION');
    });
    (0, node_test_1.it)('denies blocking incident', () => {
        const r = (0, phase10_closure_1.evaluateOtpEligibilityPure)({
            ...base,
            blockingIncidentOpen: 1,
            job: { status: 'otp_pending', isMockPayment: true },
        });
        strict_1.default.equal(r.code, 'BLOCKING_INCIDENT');
    });
    (0, node_test_1.it)('denies review not approved', () => {
        const r = (0, phase10_closure_1.evaluateOtpEligibilityPure)({
            ...base,
            reviewApproved: false,
            job: { status: 'otp_pending', isMockPayment: true },
        });
        strict_1.default.equal(r.code, 'REVIEW_NOT_APPROVED');
    });
    (0, node_test_1.it)('denies OTP reuse', () => {
        const r = (0, phase10_closure_1.evaluateOtpEligibilityPure)({
            ...base,
            job: {
                status: 'otp_pending',
                isMockPayment: true,
                workflow: { otpConfirmed: true },
            },
        });
        strict_1.default.equal(r.code, 'OTP_ALREADY_USED');
    });
    (0, node_test_1.it)('denies attempt limit', () => {
        const r = (0, phase10_closure_1.evaluateOtpEligibilityPure)({
            ...base,
            otpAttempts: 5,
            job: { status: 'otp_pending', isMockPayment: true },
        });
        strict_1.default.equal(r.code, 'OTP_ATTEMPTS_EXCEEDED');
    });
    (0, node_test_1.it)('denies testRunId mismatch', () => {
        const r = (0, phase10_closure_1.evaluateOtpEligibilityPure)({
            ...base,
            activeSuperTestRunId: 'run_a',
            job: {
                status: 'otp_pending',
                isMockPayment: true,
                isTestData: true,
                testRunId: 'run_b',
            },
        });
        strict_1.default.equal(r.code, 'TEST_RUN_MISMATCH');
    });
    (0, node_test_1.it)('denies wrong actor', () => {
        const r = (0, phase10_closure_1.evaluateOtpEligibilityPure)({
            ...base,
            actorIsCustomer: false,
            actorIsProvider: false,
            job: { status: 'otp_pending', isMockPayment: true },
        });
        strict_1.default.equal(r.code, 'UNAUTHORIZED');
    });
    (0, node_test_1.it)('allows eligible OTP', () => {
        const r = (0, phase10_closure_1.evaluateOtpEligibilityPure)({
            ...base,
            job: {
                status: 'otp_pending',
                isMockPayment: true,
                isTestData: true,
                testRunId: 'run_a',
                paymentStatus: 'mock_paid',
            },
            activeSuperTestRunId: 'run_a',
        });
        strict_1.default.equal(r.ok, true);
    });
    (0, node_test_1.it)('allows iyzico paid_held closure', () => {
        const r = (0, phase10_closure_1.evaluateOtpEligibilityPure)({
            ...base,
            job: {
                status: 'otp_pending',
                isTestData: true,
                testRunId: 'run_a',
                paymentStatus: 'odemeAlindi',
                paymentState: 'paid_held',
                isPaid: true,
                qualityApproved: true,
            },
            activeSuperTestRunId: 'run_a',
        });
        strict_1.default.equal(r.ok, true);
    });
});
