import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { generateOtpCode, hashOtpCode } from './job_otp_delivery';

const root = join(__dirname, '..', '..');
const closureSrc = readFileSync(
  join(root, 'src', 'marketplace', 'phase10_closure.ts'),
  'utf8',
);
const confirmSrc = readFileSync(
  join(root, 'src', 'payments', 'confirm_job_otp.ts'),
  'utf8',
);
const teamExecSrc = readFileSync(
  join(root, 'src', 'marketplace', 'team_execution.ts'),
  'utf8',
);

describe('job/milestone OTP: real SMS delivery replaces the test-only fixed code for real customers', () => {
  it('generateOtpCode produces a 6-digit numeric string', () => {
    for (let i = 0; i < 20; i += 1) {
      const code = generateOtpCode();
      assert.match(code, /^\d{6}$/);
    }
  });

  it('hashOtpCode is deterministic and scoped — same code under a different scope hashes differently', () => {
    const a = hashOtpCode('job_1', '123456');
    const b = hashOtpCode('job_1', '123456');
    const c = hashOtpCode('job_2', '123456');
    assert.equal(a, b);
    assert.notEqual(a, c);
  });

  it('approveJobQualityReview only fixes the 123456 code for test jobs, and sends a real hash otherwise', () => {
    assert.match(closureSrc, /job\.isTestData === true && !workflow\.testOtp/);
    assert.match(closureSrc, /if \(job\.isTestData !== true\) {/);
    assert.match(closureSrc, /generateAndSendJobOtp\(/);
    assert.match(closureSrc, /otpCodeHash: otp\.codeHash/);
  });

  it('confirm_job_otp verifies the real code against its hash, never a plaintext stored value', () => {
    assert.match(confirmSrc, /hashOtpCode\(jobId, otp\) === storedHash/);
    assert.doesNotMatch(confirmSrc, /workflow\.otpCode\b/);
  });

  it('resendJobOtp exists and is gated to real (non-test) jobs with a cooldown', () => {
    assert.match(closureSrc, /export const resendJobOtp = onCall\(/);
    assert.match(closureSrc, /job\.isTestData === true\) {\s*throw new HttpsError/);
    assert.match(closureSrc, /OTP_RESEND_COOLDOWN_MS/);
  });

  it('team milestone OTP no longer collapses to the same TEST_OTP branch regardless of isTestData', () => {
    // Regression guard for the exact bug found this session: both branches
    // of the ternary evaluated to TEST_OTP, so real customers were gated by
    // the fixed test code. This must never appear again.
    assert.doesNotMatch(
      teamExecSrc,
      /parseTruthy\(project\.isTestData\) \? TEST_OTP : TEST_OTP/,
    );
    assert.match(teamExecSrc, /hashOtpCode\(`\$\{teamProjectId\}_\$\{milestoneId\}`, otp\) === storedHash/);
  });

  it('leaderReviewTeamAssignment sends a real milestone OTP only for non-test projects', () => {
    assert.match(teamExecSrc, /if \(!parseTruthy\(project\.isTestData\)\) {/);
    assert.match(teamExecSrc, /milestoneOtpFields\.otpCodeHash = otp\.codeHash/);
  });

  it('resendTeamMilestoneOtp exists and is gated to real projects with a cooldown', () => {
    assert.match(teamExecSrc, /export const resendTeamMilestoneOtp = onCall\(/);
    assert.match(teamExecSrc, /MILESTONE_OTP_RESEND_COOLDOWN_MS/);
  });
});
