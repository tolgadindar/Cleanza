import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  generateOtpCode,
  hashOtpCode,
  issuedOtpState,
  MAX_OTP_ATTEMPTS,
  verifyStoredOtp,
} from './job_otp_delivery';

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
    assert.match(closureSrc, /otpStateRef\(jobRef\)\.set\(issuedOtpState\(otp\)/);
  });

  it('confirm_job_otp verifies the real code against its hash, never a plaintext stored value', () => {
    assert.match(confirmSrc, /verifyStoredOtp\(\{\s*ownerRef: jobRef,\s*scopeId: jobId,/);
    assert.doesNotMatch(confirmSrc, /workflow\.otpCodeHash|workflow\.otpAttemptCount/);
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
    assert.match(teamExecSrc, /scopeId: `\$\{teamProjectId\}_\$\{milestoneId\}`,\s*code: otp,/);
  });

  it('leaderReviewTeamAssignment sends a real milestone OTP only for non-test projects', () => {
    assert.match(teamExecSrc, /if \(!parseTruthy\(project\.isTestData\)\) {/);
    assert.match(teamExecSrc, /otpStateRef\(milestoneRef\)\.set\(issuedOtpState\(otp\)/);
  });

  it('resendTeamMilestoneOtp exists and is gated to real projects with a cooldown', () => {
    assert.match(teamExecSrc, /export const resendTeamMilestoneOtp = onCall\(/);
    assert.match(teamExecSrc, /MILESTONE_OTP_RESEND_COOLDOWN_MS/);
  });
});

/** In-memory stand-in for `<owner>/private/otp` with serialized transactions. */
function fakeOwner(initial: Record<string, unknown>) {
  const docs = new Map<string, Record<string, unknown>>([['private/otp', { ...initial }]]);
  let queue: Promise<unknown> = Promise.resolve();
  const refAt = (path: string) => ({
    path,
    firestore: {
      runTransaction<T>(run: (tx: unknown) => Promise<T>): Promise<T> {
        const tx = {
          get: async (ref: { path: string }) => ({ data: () => docs.get(ref.path) }),
          set: (ref: { path: string }, data: Record<string, unknown>) => {
            const next = { ...docs.get(ref.path), ...data };
            if ('lastOtpAttemptAt' in data) next.lastOtpAttemptAt = Date.now();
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
    collection: (c: string) => ({ doc: (d: string) => refAt(`${c}/${d}`) }),
  } as unknown as Parameters<typeof verifyStoredOtp>[0]['ownerRef'];
  return { ownerRef, state: () => docs.get('private/otp') ?? {} };
}

describe('OTP state is server-only and attempt limited', () => {
  const stored = { otpCodeHash: hashOtpCode('job_1', '482913') };
  const check = (ownerRef: Parameters<typeof verifyStoredOtp>[0]['ownerRef'], code: string) =>
    verifyStoredOtp({ ownerRef, scopeId: 'job_1', code });

  it('accepts the SMS code and counts only wrong ones', async () => {
    const owner = fakeOwner(stored);
    assert.deepEqual(await check(owner.ownerRef, '111111'), { outcome: 'wrong', attempts: 1 });
    assert.deepEqual(await check(owner.ownerRef, '482913'), { outcome: 'sms', attempts: 1 });
    assert.equal(owner.state().otpAttemptCount, 1);
  });

  it('locks after the limit, parallel guesses included, and then no longer tells if a code is right', async () => {
    const owner = fakeOwner(stored);
    const verdicts = await Promise.all(
      Array.from({ length: MAX_OTP_ATTEMPTS + 5 }, (_, i) => check(owner.ownerRef, String(100000 + i))),
    );
    assert.equal(verdicts.filter((v) => v.outcome === 'wrong').length, MAX_OTP_ATTEMPTS);
    assert.equal((await check(owner.ownerRef, '482913')).outcome, 'locked');
    assert.equal(owner.state().otpAttemptCount, MAX_OTP_ATTEMPTS);
  });

  it('accepts a fixed code only when the caller passes it', async () => {
    const owner = fakeOwner({});
    assert.equal((await check(owner.ownerRef, '123456')).outcome, 'wrong');
    const verdict = await verifyStoredOtp({
      ownerRef: owner.ownerRef, scopeId: 'job_1', code: '123456', testCodes: new Set(['123456']),
    });
    assert.equal(verdict.outcome, 'test');
  });

  it('a new code keeps the wrong-attempt counter', () => {
    const fields = issuedOtpState({ codeHash: 'h', sendStatus: 'sent' });
    assert.equal(fields.otpCodeHash, 'h');
    assert.equal('otpAttemptCount' in fields, false);
  });

  it('confirmJobOtp ignores workflow.testOtp on a real job (the provider can write workflow)', () => {
    assert.match(confirmSrc, /job\.isTestData === true \|\| mock \? String\(workflow\.testOtp/);
  });

  it('no writer puts the code hash back on the job or milestone doc', () => {
    const productSrc = readFileSync(join(root, 'src', 'marketplace', 'product_orders.ts'), 'utf8');
    for (const src of [closureSrc, teamExecSrc, productSrc, confirmSrc]) {
      assert.doesNotMatch(src, /otpCodeHash: otp\.|otpCodeHash = otp\./);
    }
  });

  it('no Firestore rule opens private/otp (default deny)', () => {
    const rules = readFileSync(join(root, '..', 'firestore.rules'), 'utf8');
    const jobs = rules.slice(rules.indexOf('match /jobs/{jobId} {'), rules.indexOf('// --- OFFERS ---'));
    assert.deepEqual([...jobs.matchAll(/match \/private\/(\S+)/g)].map((m) => m[1]), ['customer']);
    assert.doesNotMatch(rules, /\{[A-Za-z]+=\*\*\}\/private\//);
    const milestones = rules.slice(rules.indexOf('match /milestones/{milestoneId} {'), rules.indexOf('match /assignments/{assignmentId} {'));
    assert.equal(milestones.match(/match \//g)?.length, 1);
    assert.doesNotMatch(rules, /match \/\{[A-Za-z]+=\*\*\}/);
  });
});
