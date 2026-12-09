"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const phase10_closure_1 = require("./phase10_closure");
const root = (0, node_path_1.join)(__dirname, '..', '..');
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'phase10_closure.ts'), 'utf8');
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
    (0, node_test_1.it)('category checklist: a single generic photo is not enough for Elektrik', () => {
        const r = (0, phase10_closure_1.evaluateEvidenceComplete)({
            category: 'Elektrik',
            workflow: {
                beforeMedia: [{ label: 'Eski bağlantı' }],
                afterMedia: [{ label: 'Yeni bağlantı' }, { label: 'Çalışma kontrolü' }],
            },
        });
        strict_1.default.equal(r.beforeOk, false);
        strict_1.default.equal(r.afterOk, true);
        strict_1.default.equal(r.ok, false);
    });
    (0, node_test_1.it)('category checklist: all required Elektrik labels satisfy the gate', () => {
        const r = (0, phase10_closure_1.evaluateEvidenceComplete)({
            category: 'Elektrik',
            workflow: {
                beforeMedia: [{ label: 'Eski bağlantı' }, { label: 'Pano' }],
                afterMedia: [{ label: 'Yeni bağlantı' }, { label: 'Çalışma kontrolü' }],
            },
        });
        strict_1.default.equal(r.ok, true);
    });
    (0, node_test_1.it)('categories without a defined checklist keep the generic any-photo rule', () => {
        const r = (0, phase10_closure_1.evaluateEvidenceComplete)({
            category: 'Montaj',
            workflow: { beforeMedia: [{ label: 'photo' }], afterMedia: [{ label: 'photo' }] },
        });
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
            otpAttempts: 10,
            job: { status: 'otp_pending', isMockPayment: true },
        });
        strict_1.default.equal(r.code, 'OTP_ATTEMPTS_EXCEEDED');
    });
    (0, node_test_1.it)('allows 9 attempts within the hour (saatlik 10)', () => {
        const r = (0, phase10_closure_1.evaluateOtpEligibilityPure)({
            ...base,
            otpAttempts: 9,
            job: { status: 'otp_pending', isMockPayment: true },
        });
        strict_1.default.notEqual(r.code, 'OTP_ATTEMPTS_EXCEEDED');
    });
    (0, node_test_1.it)('resets the attempt counter after one hour without attempts', () => {
        const now = 1800000000000;
        strict_1.default.equal((0, phase10_closure_1.effectiveOtpAttempts)({ otpAttemptCount: 10, lastOtpAttemptAt: now - 30 * 60 * 1000 }, now), 10);
        strict_1.default.equal((0, phase10_closure_1.effectiveOtpAttempts)({ otpAttemptCount: 10, lastOtpAttemptAt: now - phase10_closure_1.OTP_ATTEMPT_WINDOW_MS }, now), 0);
        strict_1.default.equal((0, phase10_closure_1.effectiveOtpAttempts)({ otpAttemptCount: 10, lastOtpAttemptAt: { toMillis: () => now - 10 } }, now), 10);
        strict_1.default.equal((0, phase10_closure_1.effectiveOtpAttempts)({ otpAttemptCount: 10 }, now), 0);
        strict_1.default.equal(phase10_closure_1.MAX_OTP_ATTEMPTS, 10);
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
(0, node_test_1.describe)('P0: correction requests are capped so a customer cannot block OTP forever', () => {
    (0, node_test_1.it)('requestJobCorrection rejects a new request once MAX_CORRECTION_CYCLES is reached', () => {
        strict_1.default.match(src, /MAX_CORRECTION_CYCLES = 2/);
        strict_1.default.match(src, /CORRECTION_LIMIT_REACHED/);
        const handlerBody = src.slice(src.indexOf('export const requestJobCorrection'), src.indexOf('export const submitJobCorrection'));
        strict_1.default.match(handlerBody, /priorCycles\.size >= MAX_CORRECTION_CYCLES/);
    });
});
(0, node_test_1.describe)('P0: quality review auto-approves by default (real customer OTP closure was silently blocked before this fix)', () => {
    const handlerBody = src.slice(src.indexOf('export async function loadOtpGateContext'), src.indexOf('export async function createFinalDeliveryRecord'));
    (0, node_test_1.it)('treats review as approved unless a job explicitly opts into manual approval', () => {
        strict_1.default.match(handlerBody, /job\.phase10ReviewRequired !== true/);
    });
    (0, node_test_1.it)('still allows an explicit jobQualityReviews doc or legacy flags to satisfy an opted-in manual review', () => {
        strict_1.default.match(handlerBody, /!reviewsSnap\.empty/);
        strict_1.default.match(handlerBody, /workflow\.qualityApproved === true/);
    });
    (0, node_test_1.it)('does not weaken the independent open-correction or blocking-incident gates', () => {
        strict_1.default.match(handlerBody, /openCorrectionCount: correctionsSnap\.size/);
        strict_1.default.match(handlerBody, /blockingIncidentOpen: incidentsSnap\.size/);
    });
});
(0, node_test_1.describe)('P0: adminForceCompleteJob — admin-only OTP-bypass escape hatch', () => {
    (0, node_test_1.it)('requires the jobs.force_closure staff permission and a real reason', () => {
        const handlerBody = src.slice(src.indexOf('export const adminForceCompleteJob'), src.indexOf('/** Blocking / non-blocking incident hooks for closure. */'));
        strict_1.default.match(handlerBody, /assertStaffPermission\(ctx, 'jobs\.force_closure'\)/);
        strict_1.default.match(handlerBody, /reason\.length < 10/);
    });
    (0, node_test_1.it)('still requires complete evidence and no open blocking incident — only OTP/correction are bypassed', () => {
        const handlerBody = src.slice(src.indexOf('export const adminForceCompleteJob'), src.indexOf('/** Blocking / non-blocking incident hooks for closure. */'));
        strict_1.default.match(handlerBody, /evaluateEvidenceComplete\(job, gateCtx\.evidenceDocs\)/);
        strict_1.default.match(handlerBody, /EVIDENCE_INCOMPLETE/);
        strict_1.default.match(handlerBody, /gateCtx\.blockingIncidentOpen > 0/);
        strict_1.default.match(handlerBody, /BLOCKING_INCIDENT/);
    });
    (0, node_test_1.it)('reuses the same closure primitives as confirmJobOtp instead of a second parallel workflow', () => {
        const handlerBody = src.slice(src.indexOf('export const adminForceCompleteJob'), src.indexOf('/** Blocking / non-blocking incident hooks for closure. */'));
        strict_1.default.match(handlerBody, /createFinalDeliveryRecord\(\{/);
        strict_1.default.match(handlerBody, /revokeOperationalAddressAccess\(/);
    });
    (0, node_test_1.it)('is registered as a callable in index.ts', () => {
        const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'index.ts'), 'utf8');
        strict_1.default.match(indexSrc, /adminForceCompleteJob/);
    });
    (0, node_test_1.it)('jobs.force_closure is a real, documented permission scope', () => {
        const permsSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'admin', 'staff_permissions.ts'), 'utf8');
        strict_1.default.match(permsSrc, /'jobs\.force_closure'/);
    });
});
