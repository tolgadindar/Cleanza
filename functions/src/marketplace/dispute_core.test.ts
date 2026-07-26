import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canTransitionDisputeStatus,
  computeWarrantyState,
  duplicateClaimKey,
  isJobValidlyClosed,
  requiresManualDecisionForSeverity,
  requiresSupervisorForRefund,
  sanitizeDisputeProjection,
  shouldRecordTrustOnOpenAllegation,
  trustEventForDecision,
} from './dispute_core';

describe('dispute core', () => {
  it('warranty starts only after valid closure', () => {
    const open = computeWarrantyState({ job: { status: 'in_progress' } });
    assert.equal(open.state, 'not_applicable');
    const closed = computeWarrantyState({
      job: { status: 'completed', completedAt: new Date().toISOString() },
    });
    assert.equal(closed.state, 'active');
    assert.equal(isJobValidlyClosed({ status: 'completed', completedAt: new Date() }), true);
  });

  it('expired warranty handled correctly', () => {
    const old = new Date(Date.now() - 120 * 86_400_000);
    const calc = computeWarrantyState({
      job: { status: 'completed', completedAt: old.toISOString() },
      now: new Date(),
    });
    assert.equal(calc.state, 'expired');
    assert.equal(calc.withinClaimWindow, false);
  });

  it('dedupes duplicate claim keys', () => {
    const a = duplicateClaimKey('job1', 'cust1', 'poor_quality');
    const b = duplicateClaimKey('job1', 'cust1', 'poor_quality');
    const c = duplicateClaimKey('job1', 'cust1', 'other');
    assert.equal(a, b);
    assert.notEqual(a, c);
  });

  it('open allegation does not auto trust', () => {
    assert.equal(shouldRecordTrustOnOpenAllegation(), false);
  });

  it('provider fault decision maps to one trust event', () => {
    assert.equal(
      trustEventForDecision('provider_fault', 'partial_refund_approved'),
      'complaint_upheld',
    );
    assert.equal(trustEventForDecision('customer_fault', 'claim_rejected'), 'complaint_rejected');
  });

  it('rejected complaint does not penalize provider', () => {
    assert.equal(trustEventForDecision('no_fault', 'claim_rejected'), 'complaint_rejected');
  });

  it('critical damage requires manual decision path', () => {
    assert.equal(requiresManualDecisionForSeverity('critical'), true);
    assert.equal(requiresManualDecisionForSeverity('minor'), false);
  });

  it('high value refund requires supervisor threshold', () => {
    assert.equal(requiresSupervisorForRefund(600_000, 500_000), true);
    assert.equal(requiresSupervisorForRefund(100_000, 500_000), false);
  });

  it('sanitizes internal fields from projection', () => {
    const out = sanitizeDisputeProjection({
      status: 'opened',
      trustScore: 42,
      fraudFlags: ['x'],
      iban: 'TR00',
    });
    assert.equal(out.status, 'opened');
    assert.equal(out.trustScore, undefined);
    assert.equal(out.fraudFlags, undefined);
    assert.equal(out.iban, undefined);
  });

  it('validates dispute status transitions', () => {
    assert.equal(canTransitionDisputeStatus('opened', 'triage'), true);
    assert.equal(canTransitionDisputeStatus('closed', 'opened'), false);
    assert.equal(canTransitionDisputeStatus('closed', 'reopened'), true);
  });
});
