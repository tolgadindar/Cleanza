"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const job_otp_delivery_1 = require("./job_otp_delivery");
const root = (0, node_path_1.join)(__dirname, '..', '..');
const closureSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'phase10_closure.ts'), 'utf8');
const confirmSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'payments', 'confirm_job_otp.ts'), 'utf8');
const teamExecSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'team_execution.ts'), 'utf8');
(0, node_test_1.describe)('job/milestone OTP: real SMS delivery replaces the test-only fixed code for real customers', () => {
    (0, node_test_1.it)('generateOtpCode produces a 6-digit numeric string', () => {
        for (let i = 0; i < 20; i += 1) {
            const code = (0, job_otp_delivery_1.generateOtpCode)();
            strict_1.default.match(code, /^\d{6}$/);
        }
    });
    (0, node_test_1.it)('hashOtpCode is deterministic and scoped — same code under a different scope hashes differently', () => {
        const a = (0, job_otp_delivery_1.hashOtpCode)('job_1', '123456');
        const b = (0, job_otp_delivery_1.hashOtpCode)('job_1', '123456');
        const c = (0, job_otp_delivery_1.hashOtpCode)('job_2', '123456');
        strict_1.default.equal(a, b);
        strict_1.default.notEqual(a, c);
    });
    (0, node_test_1.it)('approveJobQualityReview only fixes the 123456 code for test jobs, and sends a real hash otherwise', () => {
        strict_1.default.match(closureSrc, /job\.isTestData === true && !workflow\.testOtp/);
        strict_1.default.match(closureSrc, /if \(job\.isTestData !== true\) {/);
        strict_1.default.match(closureSrc, /generateAndSendJobOtp\(/);
        strict_1.default.match(closureSrc, /otpCodeHash: otp\.codeHash/);
    });
    (0, node_test_1.it)('confirm_job_otp verifies the real code against its hash, never a plaintext stored value', () => {
        strict_1.default.match(confirmSrc, /hashOtpCode\(jobId, otp\) === storedHash/);
        strict_1.default.doesNotMatch(confirmSrc, /workflow\.otpCode\b/);
    });
    (0, node_test_1.it)('resendJobOtp exists and is gated to real (non-test) jobs with a cooldown', () => {
        strict_1.default.match(closureSrc, /export const resendJobOtp = onCall\(/);
        strict_1.default.match(closureSrc, /job\.isTestData === true\) {\s*throw new HttpsError/);
        strict_1.default.match(closureSrc, /OTP_RESEND_COOLDOWN_MS/);
    });
    (0, node_test_1.it)('team milestone OTP no longer collapses to the same TEST_OTP branch regardless of isTestData', () => {
        // Regression guard for the exact bug found this session: both branches
        // of the ternary evaluated to TEST_OTP, so real customers were gated by
        // the fixed test code. This must never appear again.
        strict_1.default.doesNotMatch(teamExecSrc, /parseTruthy\(project\.isTestData\) \? TEST_OTP : TEST_OTP/);
        strict_1.default.match(teamExecSrc, /hashOtpCode\(`\$\{teamProjectId\}_\$\{milestoneId\}`, otp\) === storedHash/);
    });
    (0, node_test_1.it)('leaderReviewTeamAssignment sends a real milestone OTP only for non-test projects', () => {
        strict_1.default.match(teamExecSrc, /if \(!parseTruthy\(project\.isTestData\)\) {/);
        strict_1.default.match(teamExecSrc, /milestoneOtpFields\.otpCodeHash = otp\.codeHash/);
    });
    (0, node_test_1.it)('resendTeamMilestoneOtp exists and is gated to real projects with a cooldown', () => {
        strict_1.default.match(teamExecSrc, /export const resendTeamMilestoneOtp = onCall\(/);
        strict_1.default.match(teamExecSrc, /MILESTONE_OTP_RESEND_COOLDOWN_MS/);
    });
});
