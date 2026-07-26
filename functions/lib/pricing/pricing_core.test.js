"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const pricing_core_1 = require("./pricing_core");
function obs(value, extra = {}) {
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
(0, node_test_1.describe)('pricing core', () => {
    (0, node_test_1.it)('only verified completed jobs create observations', () => {
        const closed = (0, pricing_core_1.canRecordObservation)({
            job: { status: 'completed', completedAt: new Date(), category: 'Elektrik', city: 'İzmir' },
            payment: { state: 'paid_held' },
            customerTotalMinor: 100000,
        });
        strict_1.default.equal(closed.ok, true);
        const open = (0, pricing_core_1.canRecordObservation)({
            job: { status: 'in_progress' },
            payment: { state: 'paid_held' },
            customerTotalMinor: 100000,
        });
        strict_1.default.equal(open.ok, false);
        const unpaid = (0, pricing_core_1.canRecordObservation)({
            job: { status: 'completed', completedAt: new Date(), category: 'Elektrik', city: 'İzmir' },
            payment: { state: 'pending' },
            customerTotalMinor: 100000,
        });
        strict_1.default.equal(unpaid.ok, false);
    });
    (0, node_test_1.it)('duplicate job observation key is stable', () => {
        strict_1.default.equal((0, pricing_core_1.observationDedupeKey)('j1'), (0, pricing_core_1.observationDedupeKey)('j1'));
        strict_1.default.notEqual((0, pricing_core_1.observationDedupeKey)('j1'), (0, pricing_core_1.observationDedupeKey)('j2'));
    });
    (0, node_test_1.it)('unresolved disputed jobs are excluded', () => {
        const r = (0, pricing_core_1.canRecordObservation)({
            job: { status: 'completed', completedAt: new Date(), category: 'Elektrik', city: 'İzmir' },
            payment: { state: 'paid_held' },
            hasOpenDispute: true,
            customerTotalMinor: 100000,
        });
        strict_1.default.equal(r.ok, false);
    });
    (0, node_test_1.it)('extreme outlier does not dominate estimate', () => {
        const base = Array.from({ length: 12 }, (_, i) => obs(1000000 + i * 10000));
        const withOutlier = [...base, obs(50000000)];
        const est = (0, pricing_core_1.computeRobustEstimate)({
            observations: withOutlier,
            segmentTier: 'city_detailed',
            geographicBasis: 'İzmir',
            scopeBasis: 'Elektrik',
        });
        strict_1.default.ok(est.estimatedMaxMinor < 30000000);
        strict_1.default.ok(est.outlierCount >= 1);
    });
    (0, node_test_1.it)('sparse data produces wider low-confidence range', () => {
        const sparse = (0, pricing_core_1.computeRobustEstimate)({
            observations: [obs(1000000), obs(1200000)],
            segmentTier: 'district_detailed',
            geographicBasis: 'İzmir / Bornova',
            scopeBasis: 'Elektrik',
        });
        strict_1.default.equal(sparse.confidenceLevel, 'insufficient_data');
        const widthSparse = sparse.estimatedMaxMinor - sparse.estimatedMinMinor;
        const rich = (0, pricing_core_1.computeRobustEstimate)({
            observations: Array.from({ length: 25 }, (_, i) => obs(1000000 + i * 5000)),
            segmentTier: 'district_detailed',
            geographicBasis: 'İzmir / Bornova',
            scopeBasis: 'Elektrik',
        });
        const widthRich = rich.estimatedMaxMinor - rich.estimatedMinMinor;
        strict_1.default.ok(widthSparse > widthRich);
    });
    (0, node_test_1.it)('sufficient similar data narrows range', () => {
        const est = (0, pricing_core_1.computeRobustEstimate)({
            observations: Array.from({ length: 22 }, () => obs(1050000)),
            segmentTier: 'district_detailed',
            geographicBasis: 'İzmir / Bornova',
            scopeBasis: 'Elektrik',
        });
        strict_1.default.ok(['medium_confidence', 'high_confidence'].includes(est.confidenceLevel));
        strict_1.default.ok(est.estimatedMaxMinor - est.estimatedMinMinor < 500000);
    });
    (0, node_test_1.it)('national fallback labeled when tier national', () => {
        const est = (0, pricing_core_1.computeRobustEstimate)({
            observations: [obs(900000), obs(1100000), obs(1000000)],
            segmentTier: 'national',
            geographicBasis: 'Türkiye',
            scopeBasis: 'Elektrik',
        });
        strict_1.default.match(est.estimateExplanation, /ülke geneli/i);
    });
    (0, node_test_1.it)('estimate is never binding', () => {
        const est = (0, pricing_core_1.computeRobustEstimate)({
            observations: [obs(1000000)],
            segmentTier: 'city_broad',
            geographicBasis: 'İzmir',
            scopeBasis: 'Elektrik',
        });
        strict_1.default.equal(est.isBinding, false);
    });
    (0, node_test_1.it)('provider unusual offer flagged not auto rejected', () => {
        const est = (0, pricing_core_1.computeRobustEstimate)({
            observations: Array.from({ length: 10 }, () => obs(1000000)),
            segmentTier: 'city_detailed',
            geographicBasis: 'İzmir',
            scopeBasis: 'Elektrik',
        });
        const cls = (0, pricing_core_1.classifyOffer)(3000000, est);
        strict_1.default.equal(cls, 'above_expected_range');
    });
    (0, node_test_1.it)('fixed-price candidate never activates automatically', () => {
        strict_1.default.equal((0, pricing_core_1.canAutoActivateFixedPrice)(), false);
        const ready = (0, pricing_core_1.evaluateFixedPriceCandidate)({
            sampleCount: 30,
            dispersion: 0.2,
            correctionRate: 0.02,
            disputeRate: 0.01,
            durationVariance: 0.2,
        });
        strict_1.default.equal(ready.status, 'review_ready');
        strict_1.default.equal(ready.ready, true);
    });
    (0, node_test_1.it)('campaign eligibility is server authoritative', () => {
        const ok = (0, pricing_core_1.validateCampaignEligibilityCore)({
            status: 'active',
            approvalStatus: 'approved',
            minimumOrderMinor: 50000,
            maximumDiscountMinor: 10000,
            usageLimit: 5,
            customerLimit: 1,
            budgetMinor: 100000,
            spentMinor: 0,
            eligibleCategories: ['Elektrik'],
        }, { customerId: 'c1', category: 'Elektrik', city: 'İzmir', orderMinor: 200000 });
        strict_1.default.equal(ok.ok, true);
        const expired = (0, pricing_core_1.validateCampaignEligibilityCore)({ status: 'active', approvalStatus: 'approved', endAt: '2020-01-01' }, { customerId: 'c1', category: 'Elektrik', city: 'İzmir', orderMinor: 200000 });
        strict_1.default.equal(expired.ok, false);
    });
    (0, node_test_1.it)('negative price impossible', () => {
        const r = (0, pricing_core_1.validateCampaignEligibilityCore)({
            status: 'active',
            approvalStatus: 'approved',
            maximumDiscountMinor: 500000,
            discountPercent: 100,
        }, { customerId: 'c1', category: 'Elektrik', city: 'İzmir', orderMinor: 10000 });
        strict_1.default.equal(r.ok, false);
    });
    (0, node_test_1.it)('self-referral denied', () => {
        const r = (0, pricing_core_1.validateReferralCore)({
            referrerId: 'u1',
            referredId: 'u1',
            jobCompleted: true,
        });
        strict_1.default.equal(r.ok, false);
        strict_1.default.equal(r.reason, 'self_referral');
    });
    (0, node_test_1.it)('referral reward only after completion', () => {
        const r = (0, pricing_core_1.validateReferralCore)({
            referrerId: 'u1',
            referredId: 'u2',
            jobCompleted: false,
        });
        strict_1.default.equal(r.ok, false);
    });
    (0, node_test_1.it)('customer projection hides internal pricing logic', () => {
        const out = (0, pricing_core_1.sanitizeCustomerPriceProjection)({
            estimatedMinMinor: 100000,
            margin: 0.15,
            outlierThreshold: 2.5,
            estimateExplanation: 'test',
        });
        strict_1.default.equal(out.margin, undefined);
        strict_1.default.equal(out.outlierThreshold, undefined);
        strict_1.default.equal(out['isBinding'], false);
    });
    (0, node_test_1.it)('provider projection hides competitor data', () => {
        const out = (0, pricing_core_1.sanitizeProviderPriceProjection)({
            estimatedMinMinor: 100000,
            competitorOffers: [{ id: 'x' }],
            customerPaymentMethod: 'card',
        });
        strict_1.default.equal(out.competitorOffers, undefined);
        strict_1.default.equal(out.customerPaymentMethod, undefined);
    });
    (0, node_test_1.it)('correction observations are down-weighted', () => {
        strict_1.default.ok((0, pricing_core_1.observationWeight)(obs(1000000, { isCorrection: true })) < (0, pricing_core_1.observationWeight)(obs(1000000)));
    });
    (0, node_test_1.it)('detectOutlierIndices finds extremes', () => {
        const idx = (0, pricing_core_1.detectOutlierIndices)([100, 102, 98, 101, 99, 500]);
        strict_1.default.ok(idx.has(5));
    });
});
