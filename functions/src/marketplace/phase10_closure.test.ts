import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  evaluateEvidenceComplete,
  evaluateOtpEligibilityPure,
} from './phase10_closure';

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
      otpAttempts: 5,
      job: { status: 'otp_pending', isMockPayment: true },
    });
    assert.equal(r.code, 'OTP_ATTEMPTS_EXCEEDED');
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
