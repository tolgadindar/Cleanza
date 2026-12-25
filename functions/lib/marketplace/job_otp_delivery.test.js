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
        strict_1.default.match(closureSrc, /otpStateRef\(jobRef\)\.set\(issuedOtpState\(otp\)/);
    });
    (0, node_test_1.it)('confirm_job_otp verifies the real code against its hash, never a plaintext stored value', () => {
        strict_1.default.match(confirmSrc, /verifyStoredOtp\(\{\s*ownerRef: jobRef,\s*scopeId: jobId,/);
        strict_1.default.doesNotMatch(confirmSrc, /workflow\.otpCodeHash|workflow\.otpAttemptCount/);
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
        strict_1.default.match(teamExecSrc, /scopeId: `\$\{teamProjectId\}_\$\{milestoneId\}`,\s*code: otp,/);
    });
    (0, node_test_1.it)('leaderReviewTeamAssignment sends a real milestone OTP only for non-test projects', () => {
        strict_1.default.match(teamExecSrc, /if \(!parseTruthy\(project\.isTestData\)\) {/);
        strict_1.default.match(teamExecSrc, /otpStateRef\(milestoneRef\)\.set\(issuedOtpState\(otp\)/);
    });
    (0, node_test_1.it)('resendTeamMilestoneOtp exists and is gated to real projects with a cooldown', () => {
        strict_1.default.match(teamExecSrc, /export const resendTeamMilestoneOtp = onCall\(/);
        strict_1.default.match(teamExecSrc, /MILESTONE_OTP_RESEND_COOLDOWN_MS/);
    });
});
/** In-memory stand-in for `<owner>/private/otp` with serialized transactions. */
function fakeOwner(initial) {
    const docs = new Map([['private/otp', { ...initial }]]);
    let queue = Promise.resolve();
    const refAt = (path) => ({
        path,
        firestore: {
            runTransaction(run) {
                const tx = {
                    get: async (ref) => ({ data: () => docs.get(ref.path) }),
                    set: (ref, data) => {
                        const next = { ...docs.get(ref.path), ...data };
                        if ('lastOtpAttemptAt' in data)
                            next.lastOtpAttemptAt = Date.now();
                        docs.set(ref.path, next);
                    },
                };
                const result = queue.then(() => run(tx));
                queue = result.catch(() => undefined);
                return result;
            },
        },
    });
    const ownerRef = {
        collection: (c) => ({ doc: (d) => refAt(`${c}/${d}`) }),
    };
    return { ownerRef, state: () => docs.get('private/otp') ?? {} };
}
(0, node_test_1.describe)('OTP state is server-only and attempt limited', () => {
    const stored = { otpCodeHash: (0, job_otp_delivery_1.hashOtpCode)('job_1', '482913') };
    const check = (ownerRef, code) => (0, job_otp_delivery_1.verifyStoredOtp)({ ownerRef, scopeId: 'job_1', code });
    (0, node_test_1.it)('accepts the SMS code and counts only wrong ones', async () => {
        const owner = fakeOwner(stored);
        strict_1.default.deepEqual(await check(owner.ownerRef, '111111'), { outcome: 'wrong', attempts: 1 });
        strict_1.default.deepEqual(await check(owner.ownerRef, '482913'), { outcome: 'sms', attempts: 1 });
        strict_1.default.equal(owner.state().otpAttemptCount, 1);
    });
    (0, node_test_1.it)('locks after the limit, parallel guesses included, and then no longer tells if a code is right', async () => {
        const owner = fakeOwner(stored);
        const verdicts = await Promise.all(Array.from({ length: job_otp_delivery_1.MAX_OTP_ATTEMPTS + 5 }, (_, i) => check(owner.ownerRef, String(100000 + i))));
        strict_1.default.equal(verdicts.filter((v) => v.outcome === 'wrong').length, job_otp_delivery_1.MAX_OTP_ATTEMPTS);
        strict_1.default.equal((await check(owner.ownerRef, '482913')).outcome, 'locked');
        strict_1.default.equal(owner.state().otpAttemptCount, job_otp_delivery_1.MAX_OTP_ATTEMPTS);
    });
    (0, node_test_1.it)('accepts a fixed code only when the caller passes it', async () => {
        const owner = fakeOwner({});
        strict_1.default.equal((await check(owner.ownerRef, '123456')).outcome, 'wrong');
        const verdict = await (0, job_otp_delivery_1.verifyStoredOtp)({
            ownerRef: owner.ownerRef, scopeId: 'job_1', code: '123456', testCodes: new Set(['123456']),
        });
        strict_1.default.equal(verdict.outcome, 'test');
    });
    (0, node_test_1.it)('a new code keeps the wrong-attempt counter', () => {
        const fields = (0, job_otp_delivery_1.issuedOtpState)({ codeHash: 'h', sendStatus: 'sent' });
        strict_1.default.equal(fields.otpCodeHash, 'h');
        strict_1.default.equal('otpAttemptCount' in fields, false);
    });
    (0, node_test_1.it)('confirmJobOtp ignores workflow.testOtp on a real job (the provider can write workflow)', () => {
        strict_1.default.match(confirmSrc, /job\.isTestData === true \|\| mock \? String\(workflow\.testOtp/);
    });
    (0, node_test_1.it)('no writer puts the code hash back on the job or milestone doc', () => {
        const productSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'product_orders.ts'), 'utf8');
        for (const src of [closureSrc, teamExecSrc, productSrc, confirmSrc]) {
            strict_1.default.doesNotMatch(src, /otpCodeHash: otp\.|otpCodeHash = otp\./);
        }
    });
    (0, node_test_1.it)('no Firestore rule opens private/otp (default deny)', () => {
        const rules = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, '..', 'firestore.rules'), 'utf8');
        const jobs = rules.slice(rules.indexOf('match /jobs/{jobId} {'), rules.indexOf('// --- OFFERS ---'));
        strict_1.default.deepEqual([...jobs.matchAll(/match \/private\/(\S+)/g)].map((m) => m[1]), ['customer']);
        strict_1.default.doesNotMatch(rules, /\{[A-Za-z]+=\*\*\}\/private\//);
        const milestones = rules.slice(rules.indexOf('match /milestones/{milestoneId} {'), rules.indexOf('match /assignments/{assignmentId} {'));
        strict_1.default.equal(milestones.match(/match \//g)?.length, 1);
        strict_1.default.doesNotMatch(rules, /match \/\{[A-Za-z]+=\*\*\}/);
    });
});
