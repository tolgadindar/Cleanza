import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateTrustRestrictions,
  evaluateMandatoryTraining,
} from './provider_eligibility';

describe('provider eligibility', () => {
  it('denies critical risk providers', () => {
    const result = evaluateTrustRestrictions(
      { riskLevel: 'critical', trustLevel: 'standard', trustScore: 50 },
      { providerId: 'p1', category: 'Elektrik', environment: 'sandbox' },
    );
    assert.equal(result.ok, false);
  });

  it('denies missing mandatory training via certifications', () => {
    const result = evaluateMandatoryTraining(
      [],
      ['academy_cleanza_system'],
      'Elektrik',
    );
    assert.equal(result.ok, false);
  });

  it('allows active certification', () => {
    const result = evaluateMandatoryTraining(
      [{ courseId: 'academy_cleanza_system', competency: 'Genel', status: 'active' }],
      ['academy_cleanza_system'],
      'Elektrik',
    );
    assert.equal(result.ok, true);
  });

  it('respects category restriction', () => {
    const result = evaluateTrustRestrictions(
      {
        trustLevel: 'trusted',
        riskLevel: 'low',
        operationalRestrictions: { blockedCategories: ['Elektrik'] },
      },
      { providerId: 'p1', category: 'Elektrik', environment: 'sandbox' },
    );
    assert.equal(result.ok, false);
  });
});
