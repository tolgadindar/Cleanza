import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  evaluateEvidenceComplete,
  effectiveOtpAttempts,
  evaluateOtpEligibilityPure,
  MAX_OTP_ATTEMPTS,
  OTP_ATTEMPT_WINDOW_MS,
} from './phase10_closure';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'marketplace', 'phase10_closure.ts'), 'utf8');

describe('Phase 10 evidence completeness', () => {
  it('denies missing before evidence', () => {
    const r = evaluateEvidenceComplete({
      workflow: { afterMediaCompleted: true },
    });
    assert.equal(r.beforeOk, false);
    assert.equal(r.ok, false);
  });

  it('denies missing after evidence', () => {
    const r = evaluateEvidenceComplete({
      hasBeforeEvidence: true,
    });
    assert.equal(r.afterOk, false);
    assert.equal(r.ok, false);
  });

  it('accepts stage docs', () => {
    const r = evaluateEvidenceComplete({}, [
      { evidenceStage: 'before' },
      { evidenceStage: 'after' },
    ]);
    assert.equal(r.ok, true);
  });

  it('category checklist: a single generic photo is not enough for Elektrik', () => {
    const r = evaluateEvidenceComplete({
      category: 'Elektrik',
      workflow: {
        beforeMedia: [{ label: 'Eski bağlantı' }],
        afterMedia: [{ label: 'Yeni bağlantı' }, { label: 'Çalışma kontrolü' }],
      },
    });
    assert.equal(r.beforeOk, false);
    assert.equal(r.afterOk, true);
    assert.equal(r.ok, false);
  });

  it('category checklist: all required Elektrik labels satisfy the gate', () => {
    const r = evaluateEvidenceComplete({
      category: 'Elektrik',
      workflow: {
        beforeMedia: [{ label: 'Eski bağlantı' }, { label: 'Pano' }],
        afterMedia: [{ label: 'Yeni bağlantı' }, { label: 'Çalışma kontrolü' }],
      },
    });
    assert.equal(r.ok, true);
  });

  it('categories without a defined checklist keep the generic any-photo rule', () => {
    const r = evaluateEvidenceComplete({
      category: 'Montaj',
      workflow: { beforeMedia: [{ label: 'photo' }], afterMedia: [{ label: 'photo' }] },
    });
    assert.equal(r.ok, true);
  });
});

describe('Phase 10 OTP eligibility', () => {
  const base = {
    actorUid: 'cust_1',
    actorIsCustomer: true,
    actorIsProvider: false,
    openCorrectionCount: 0,
    reviewApproved: true,
    blockingIncidentOpen: 0,
    evidenceDocs: [{ evidenceStage: 'before' }, { evidenceStage: 'after' }],
  };

  it('denies early OTP (work_completed)', () => {
    const r = evaluateOtpEligibilityPure({
      ...base,
      job: { status: 'work_completed', isMockPayment: true },
    });
    assert.equal(r.code, 'WRONG_STATUS');
  });

  it('denies open correction', () => {
    const r = evaluateOtpEligibilityPure({
      ...base,
      openCorrectionCount: 1,
      job: { status: 'otp_pending', isMockPayment: true },
    });
    assert.equal(r.code, 'OPEN_CORRECTION');
  });

  it('denies blocking incident', () => {
    const r = evaluateOtpEligibilityPure({
      ...base,
      blockingIncidentOpen: 1,
      job: { status: 'otp_pending', isMockPayment: true },
    });
    assert.equal(r.code, 'BLOCKING_INCIDENT');
  });

  it('denies review not approved', () => {
    const r = evaluateOtpEligibilityPure({
      ...base,
      reviewApproved: false,
      job: { status: 'otp_pending', isMockPayment: true },
    });
    assert.equal(r.code, 'REVIEW_NOT_APPROVED');
  });

  it('denies OTP reuse', () => {
    const r = evaluateOtpEligibilityPure({
      ...base,
      job: {
        status: 'otp_pending',
        isMockPayment: true,
        workflow: { otpConfirmed: true },
      },
    });
    assert.equal(r.code, 'OTP_ALREADY_USED');
  });

  it('denies attempt limit', () => {
    const r = evaluateOtpEligibilityPure({
      ...base,
      otpAttempts: 10,
      job: { status: 'otp_pending', isMockPayment: true },
    });
    assert.equal(r.code, 'OTP_ATTEMPTS_EXCEEDED');
  });

  it('allows 9 attempts within the hour (saatlik 10)', () => {
    const r = evaluateOtpEligibilityPure({
      ...base,
      otpAttempts: 9,
      job: { status: 'otp_pending', isMockPayment: true },
    });
    assert.notEqual(r.code, 'OTP_ATTEMPTS_EXCEEDED');
  });

  it('resets the attempt counter after one hour without attempts', () => {
    const now = 1_800_000_000_000;
    assert.equal(effectiveOtpAttempts({ otpAttemptCount: 10, lastOtpAttemptAt: now - 30 * 60 * 1000 }, now), 10);
    assert.equal(effectiveOtpAttempts({ otpAttemptCount: 10, lastOtpAttemptAt: now - OTP_ATTEMPT_WINDOW_MS }, now), 0);
    assert.equal(effectiveOtpAttempts({ otpAttemptCount: 10, lastOtpAttemptAt: { toMillis: () => now - 10 } }, now), 10);
    assert.equal(effectiveOtpAttempts({ otpAttemptCount: 10 }, now), 0);
    assert.equal(MAX_OTP_ATTEMPTS, 10);
  });

  it('denies testRunId mismatch', () => {
    const r = evaluateOtpEligibilityPure({
      ...base,
      activeSuperTestRunId: 'run_a',
      job: {
        status: 'otp_pending',
        isMockPayment: true,
        isTestData: true,
        testRunId: 'run_b',
      },
    });
    assert.equal(r.code, 'TEST_RUN_MISMATCH');
  });

  it('denies wrong actor', () => {
    const r = evaluateOtpEligibilityPure({
      ...base,
      actorIsCustomer: false,
      actorIsProvider: false,
      job: { status: 'otp_pending', isMockPayment: true },
    });
    assert.equal(r.code, 'UNAUTHORIZED');
  });

  it('allows eligible OTP', () => {
    const r = evaluateOtpEligibilityPure({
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
    assert.equal(r.ok, true);
  });

  it('allows iyzico paid_held closure', () => {
    const r = evaluateOtpEligibilityPure({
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
    assert.equal(r.ok, true);
  });
});

describe('P0: correction requests are capped so a customer cannot block OTP forever', () => {
  it('requestJobCorrection rejects a new request once MAX_CORRECTION_CYCLES is reached', () => {
    assert.match(src, /MAX_CORRECTION_CYCLES = 2/);
    assert.match(src, /CORRECTION_LIMIT_REACHED/);
    const handlerBody = src.slice(
      src.indexOf('export const requestJobCorrection'),
      src.indexOf('export const submitJobCorrection'),
    );
    assert.match(handlerBody, /priorCycles\.size >= MAX_CORRECTION_CYCLES/);
  });
});

describe('P0: quality review auto-approves by default (real customer OTP closure was silently blocked before this fix)', () => {
  const handlerBody = src.slice(
    src.indexOf('export async function loadOtpGateContext'),
    src.indexOf('export async function createFinalDeliveryRecord'),
  );

  it('treats review as approved unless a job explicitly opts into manual approval', () => {
    assert.match(handlerBody, /job\.phase10ReviewRequired !== true/);
  });

  it('still allows an explicit jobQualityReviews doc or legacy flags to satisfy an opted-in manual review', () => {
    assert.match(handlerBody, /!reviewsSnap\.empty/);
    assert.match(handlerBody, /workflow\.qualityApproved === true/);
  });

  it('does not weaken the independent open-correction or blocking-incident gates', () => {
    assert.match(handlerBody, /openCorrectionCount: correctionsSnap\.size/);
    assert.match(handlerBody, /blockingIncidentOpen: incidentsSnap\.size/);
  });
});

describe('P0: adminForceCompleteJob — admin-only OTP-bypass escape hatch', () => {
  it('requires the jobs.force_closure staff permission and a real reason', () => {
    const handlerBody = src.slice(
      src.indexOf('export const adminForceCompleteJob'),
      src.indexOf('/** Blocking / non-blocking incident hooks for closure. */'),
    );
    assert.match(handlerBody, /assertStaffPermission\(ctx, 'jobs\.force_closure'\)/);
    assert.match(handlerBody, /reason\.length < 10/);
  });

  it('still requires complete evidence and no open blocking incident — only OTP/correction are bypassed', () => {
    const handlerBody = src.slice(
      src.indexOf('export const adminForceCompleteJob'),
      src.indexOf('/** Blocking / non-blocking incident hooks for closure. */'),
    );
    assert.match(handlerBody, /evaluateEvidenceComplete\(job, gateCtx\.evidenceDocs\)/);
    assert.match(handlerBody, /EVIDENCE_INCOMPLETE/);
    assert.match(handlerBody, /gateCtx\.blockingIncidentOpen > 0/);
    assert.match(handlerBody, /BLOCKING_INCIDENT/);
  });

  it('reuses the same closure primitives as confirmJobOtp instead of a second parallel workflow', () => {
    const handlerBody = src.slice(
      src.indexOf('export const adminForceCompleteJob'),
      src.indexOf('/** Blocking / non-blocking incident hooks for closure. */'),
    );
    assert.match(handlerBody, /createFinalDeliveryRecord\(\{/);
    assert.match(handlerBody, /revokeOperationalAddressAccess\(/);
  });

  it('is registered as a callable in index.ts', () => {
    const indexSrc = readFileSync(join(root, 'src', 'index.ts'), 'utf8');
    assert.match(indexSrc, /adminForceCompleteJob/);
  });

  it('jobs.force_closure is a real, documented permission scope', () => {
    const permsSrc = readFileSync(join(root, 'src', 'admin', 'staff_permissions.ts'), 'utf8');
    assert.match(permsSrc, /'jobs\.force_closure'/);
  });
});
