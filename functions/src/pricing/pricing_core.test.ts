import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canAutoActivateFixedPrice,
  canRecordObservation,
  classifyOffer,
  computeRobustEstimate,
  detectOutlierIndices,
  evaluateFixedPriceCandidate,
  observationDedupeKey,
  observationWeight,
  sanitizeCustomerPriceProjection,
  sanitizeProviderPriceProjection,
  validateCampaignEligibilityCore,
  validateReferralCore,
  type PriceObservationInput,
} from './pricing_core';

function obs(value: number, extra: Partial<PriceObservationInput> = {}): PriceObservationInput {
  return {
    jobId: `job_${value}`,
    customerTotalMinor: value,
    category: 'Elektrik',
    city: 'İzmir',
    district: 'Bornova',
    completedAt: new Date('2026-06-01'),
    ...extra,
  };
}

describe('pricing core', () => {
  it('only verified completed jobs create observations', () => {
    const closed = canRecordObservation({
      job: { status: 'completed', completedAt: new Date(), category: 'Elektrik', city: 'İzmir' },
      payment: { state: 'paid_held' },
      customerTotalMinor: 100000,
    });
    assert.equal(closed.ok, true);
    const open = canRecordObservation({
      job: { status: 'in_progress' },
      payment: { state: 'paid_held' },
      customerTotalMinor: 100000,
    });
    assert.equal(open.ok, false);
    const unpaid = canRecordObservation({
      job: { status: 'completed', completedAt: new Date(), category: 'Elektrik', city: 'İzmir' },
      payment: { state: 'pending' },
      customerTotalMinor: 100000,
    });
    assert.equal(unpaid.ok, false);
  });

  it('duplicate job observation key is stable', () => {
    assert.equal(observationDedupeKey('j1'), observationDedupeKey('j1'));
    assert.notEqual(observationDedupeKey('j1'), observationDedupeKey('j2'));
  });

  it('unresolved disputed jobs are excluded', () => {
    const r = canRecordObservation({
      job: { status: 'completed', completedAt: new Date(), category: 'Elektrik', city: 'İzmir' },
      payment: { state: 'paid_held' },
      hasOpenDispute: true,
      customerTotalMinor: 100000,
    });
    assert.equal(r.ok, false);
  });

  it('extreme outlier does not dominate estimate', () => {
    const base = Array.from({ length: 12 }, (_, i) => obs(1_000_000 + i * 10_000));
    const withOutlier = [...base, obs(50_000_000)];
    const est = computeRobustEstimate({
      observations: withOutlier,
      segmentTier: 'city_detailed',
      geographicBasis: 'İzmir',
      scopeBasis: 'Elektrik',
    });
    assert.ok(est.estimatedMaxMinor < 30_000_000);
    assert.ok(est.outlierCount >= 1);
  });

  it('sparse data produces wider low-confidence range', () => {
    const sparse = computeRobustEstimate({
      observations: [obs(1_000_000), obs(1_200_000)],
      segmentTier: 'district_detailed',
      geographicBasis: 'İzmir / Bornova',
      scopeBasis: 'Elektrik',
    });
    assert.equal(sparse.confidenceLevel, 'insufficient_data');
    const widthSparse = sparse.estimatedMaxMinor - sparse.estimatedMinMinor;
    const rich = computeRobustEstimate({
      observations: Array.from({ length: 25 }, (_, i) => obs(1_000_000 + i * 5_000)),
      segmentTier: 'district_detailed',
      geographicBasis: 'İzmir / Bornova',
      scopeBasis: 'Elektrik',
    });
    const widthRich = rich.estimatedMaxMinor - rich.estimatedMinMinor;
    assert.ok(widthSparse > widthRich);
  });

  it('sufficient similar data narrows range', () => {
    const est = computeRobustEstimate({
      observations: Array.from({ length: 22 }, () => obs(1_050_000)),
      segmentTier: 'district_detailed',
      geographicBasis: 'İzmir / Bornova',
      scopeBasis: 'Elektrik',
    });
    assert.ok(['medium_confidence', 'high_confidence'].includes(est.confidenceLevel));
    assert.ok(est.estimatedMaxMinor - est.estimatedMinMinor < 500_000);
  });

  it('national fallback labeled when tier national', () => {
    const est = computeRobustEstimate({
      observations: [obs(900_000), obs(1_100_000), obs(1_000_000)],
      segmentTier: 'national',
      geographicBasis: 'Türkiye',
      scopeBasis: 'Elektrik',
    });
    assert.match(est.estimateExplanation, /ülke geneli/i);
  });

  it('estimate is never binding', () => {
    const est = computeRobustEstimate({
      observations: [obs(1_000_000)],
      segmentTier: 'city_broad',
      geographicBasis: 'İzmir',
      scopeBasis: 'Elektrik',
    });
    assert.equal(est.isBinding, false);
  });

  it('provider unusual offer flagged not auto rejected', () => {
    const est = computeRobustEstimate({
      observations: Array.from({ length: 10 }, () => obs(1_000_000)),
      segmentTier: 'city_detailed',
      geographicBasis: 'İzmir',
      scopeBasis: 'Elektrik',
    });
    const cls = classifyOffer(3_000_000, est);
    assert.equal(cls, 'above_expected_range');
  });

  it('fixed-price candidate never activates automatically', () => {
    assert.equal(canAutoActivateFixedPrice(), false);
    const ready = evaluateFixedPriceCandidate({
      sampleCount: 30,
      dispersion: 0.2,
      correctionRate: 0.02,
      disputeRate: 0.01,
      durationVariance: 0.2,
    });
    assert.equal(ready.status, 'review_ready');
    assert.equal(ready.ready, true);
  });

  it('campaign eligibility is server authoritative', () => {
    const ok = validateCampaignEligibilityCore(
      {
        status: 'active',
        approvalStatus: 'approved',
        minimumOrderMinor: 50000,
        maximumDiscountMinor: 10000,
        usageLimit: 5,
        customerLimit: 1,
        budgetMinor: 100000,
        spentMinor: 0,
        eligibleCategories: ['Elektrik'],
      },
      { customerId: 'c1', category: 'Elektrik', city: 'İzmir', orderMinor: 200000 },
    );
    assert.equal(ok.ok, true);
    const expired = validateCampaignEligibilityCore(
      { status: 'active', approvalStatus: 'approved', endAt: '2020-01-01' },
      { customerId: 'c1', category: 'Elektrik', city: 'İzmir', orderMinor: 200000 },
    );
    assert.equal(expired.ok, false);
  });

  it('negative price impossible', () => {
    const r = validateCampaignEligibilityCore(
      {
        status: 'active',
        approvalStatus: 'approved',
        maximumDiscountMinor: 500000,
        discountPercent: 100,
      },
      { customerId: 'c1', category: 'Elektrik', city: 'İzmir', orderMinor: 10000 },
    );
    assert.equal(r.ok, false);
  });

  it('self-referral denied', () => {
    const r = validateReferralCore({
      referrerId: 'u1',
      referredId: 'u1',
      jobCompleted: true,
    });
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'self_referral');
  });

  it('referral reward only after completion', () => {
    const r = validateReferralCore({
      referrerId: 'u1',
      referredId: 'u2',
      jobCompleted: false,
    });
    assert.equal(r.ok, false);
  });

  it('customer projection hides internal pricing logic', () => {
    const out = sanitizeCustomerPriceProjection({
      estimatedMinMinor: 100000,
      margin: 0.15,
      outlierThreshold: 2.5,
      estimateExplanation: 'test',
    });
    assert.equal(out.margin, undefined);
    assert.equal(out.outlierThreshold, undefined);
    assert.equal((out as Record<string, unknown>)['isBinding'], false);
  });

  it('provider projection hides competitor data', () => {
    const out = sanitizeProviderPriceProjection({
      estimatedMinMinor: 100000,
      competitorOffers: [{ id: 'x' }],
      customerPaymentMethod: 'card',
    });
    assert.equal(out.competitorOffers, undefined);
    assert.equal(out.customerPaymentMethod, undefined);
  });

  it('correction observations are down-weighted', () => {
    assert.ok(observationWeight(obs(1_000_000, { isCorrection: true })) < observationWeight(obs(1_000_000)));
  });

  it('detectOutlierIndices finds extremes', () => {
    const idx = detectOutlierIndices([100, 102, 98, 101, 99, 500]);
    assert.ok(idx.has(5));
  });
});
