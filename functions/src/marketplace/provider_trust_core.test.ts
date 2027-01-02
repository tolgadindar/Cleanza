import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTrustScore,
  dedupeEvents,
  ratingEventDelta,
  trustLevelFromScore,
  customerTrustBadges,
  validateCustomerRatingAttempt,
} from './provider_trust_core';

describe('provider trust core', () => {
  it('does not inflate new provider score', () => {
    const result = calculateTrustScore([]);
    assert.ok(result.trustScore <= 62);
    assert.equal(result.minimumSampleApplied, true);
  });

  it('dedupes events by eventKey', () => {
    const now = new Date();
    const events = dedupeEvents([
      { eventType: 'job_completed_clean', eventKey: 'a', occurredAt: now },
      { eventType: 'job_completed_clean', eventKey: 'a', occurredAt: now },
    ]);
    assert.equal(events.length, 1);
  });

  it('penalizes provider cancellation not customer cancellation', () => {
    const now = new Date();
    const provider = calculateTrustScore([
      { eventType: 'provider_cancellation', eventKey: 'p1', occurredAt: now },
      { eventType: 'job_completed_clean', eventKey: 'j1', occurredAt: now },
      { eventType: 'job_completed_clean', eventKey: 'j2', occurredAt: now },
      { eventType: 'job_completed_clean', eventKey: 'j3', occurredAt: now },
      { eventType: 'job_completed_clean', eventKey: 'j4', occurredAt: now },
      { eventType: 'job_completed_clean', eventKey: 'j5', occurredAt: now },
    ]);
    const customer = calculateTrustScore([
      { eventType: 'customer_cancellation', eventKey: 'c1', occurredAt: now },
      { eventType: 'job_completed_clean', eventKey: 'j1', occurredAt: now },
      { eventType: 'job_completed_clean', eventKey: 'j2', occurredAt: now },
      { eventType: 'job_completed_clean', eventKey: 'j3', occurredAt: now },
      { eventType: 'job_completed_clean', eventKey: 'j4', occurredAt: now },
      { eventType: 'job_completed_clean', eventKey: 'j5', occurredAt: now },
    ]);
    assert.ok(provider.trustScore < customer.trustScore);
  });

  it('treats upheld and rejected complaints differently', () => {
    const now = new Date();
    const base = [
      { eventType: 'job_completed_clean' as const, eventKey: 'j1', occurredAt: now },
      { eventType: 'job_completed_clean' as const, eventKey: 'j2', occurredAt: now },
      { eventType: 'job_completed_clean' as const, eventKey: 'j3', occurredAt: now },
      { eventType: 'job_completed_clean' as const, eventKey: 'j4', occurredAt: now },
      { eventType: 'job_completed_clean' as const, eventKey: 'j5', occurredAt: now },
    ];
    const upheld = calculateTrustScore([...base, { eventType: 'complaint_upheld', eventKey: 'cu1', occurredAt: now }]);
    const rejected = calculateTrustScore([...base, { eventType: 'complaint_rejected', eventKey: 'cr1', occurredAt: now }]);
    assert.ok(upheld.trustScore < rejected.trustScore);
  });

  it('applies safety override to critical risk', () => {
    const now = new Date();
    const result = calculateTrustScore([
      { eventType: 'fraud_signal', eventKey: 'f1', occurredAt: now, riskOverride: 'critical' },
    ]);
    assert.equal(result.riskLevel, 'critical');
  });

  it('maps trust levels from score', () => {
    assert.equal(trustLevelFromScore(20), 'restricted');
    assert.equal(trustLevelFromScore(40), 'probation');
    assert.equal(trustLevelFromScore(60), 'standard');
    assert.equal(trustLevelFromScore(75), 'trusted');
    assert.equal(trustLevelFromScore(90), 'elite');
  });

  it('blocks self-rating and duplicate rating', () => {
    assert.equal(
      validateCustomerRatingAttempt({
        jobStatus: 'completed',
        jobCustomerId: 'c1',
        raterId: 'p1',
        providerIdOnJob: 'p1',
        existingRatingKeys: [],
        ratingKey: 'job1',
      }).ok,
      false,
    );
    assert.equal(
      validateCustomerRatingAttempt({
        jobStatus: 'completed',
        jobCustomerId: 'c1',
        raterId: 'c1',
        providerIdOnJob: 'p1',
        existingRatingKeys: ['job1'],
        ratingKey: 'job1',
      }).ok,
      false,
    );
  });

  it('customer badges hide internal risk', () => {
    const badges = customerTrustBadges({
      trustLevel: 'restricted',
      trustScore: 10,
      customerRatingCount: 10,
      customerRatingAverage: 4.8,
      documentsValid: true,
      identityVerified: true,
      academyCompletionRate: 1,
      completedJobCount: 20,
      ustaTier: 'rozetli',
    });
    assert.ok(!badges.some((b) => b.includes('risk')));
    assert.ok(badges.includes('Kimliği doğrulandı'));
    assert.ok(badges.includes('Rozetli Usta'));
  });
});
