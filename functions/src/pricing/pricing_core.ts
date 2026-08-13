/**
 * Phase 17 — dynamic price learning, estimates and growth pure logic (testable).
 */

export const PRICE_MODEL_VERSION = 'cleanza_price_v1';
export const CURRENCY = 'TRY';

export type Environment = 'sandbox' | 'live';

export type ConfidenceLevel =
  | 'insufficient_data'
  | 'initial_estimate'
  | 'medium_confidence'
  | 'high_confidence';

export type OfferRangeClassification =
  | 'within_expected_range'
  | 'below_expected_range'
  | 'above_expected_range'
  | 'insufficient_data';

export type FixedPriceCandidateStatus =
  | 'collecting_data'
  | 'review_ready'
  | 'approved_for_pilot'
  | 'active'
  | 'paused'
  | 'retired';

export type SegmentTier =
  | 'district_detailed'
  | 'city_detailed'
  | 'city_broad'
  | 'national'
  | 'admin_provisional';

export type PriceObservationInput = {
  jobId: string;
  customerTotalMinor: number;
  providerNetMinor?: number;
  category: string;
  subcategory?: string;
  city: string;
  district?: string;
  scopeAttributes?: Record<string, unknown>;
  completedAt?: Date;
  isCorrection?: boolean;
  isGoodwill?: boolean;
  isEmergency?: boolean;
  isBundled?: boolean;
  weight?: number;
};

export type PriceEstimateResult = {
  estimatedMinMinor: number;
  estimatedMaxMinor: number;
  typicalPriceMinor: number | null;
  currency: string;
  confidenceLevel: ConfidenceLevel;
  sampleSizeBand: string;
  geographicBasis: string;
  scopeBasis: string;
  estimateExplanation: string;
  exclusions: string[];
  modelVersion: string;
  segmentTier: SegmentTier;
  sampleCount: number;
  outlierCount: number;
  excludedCount: number;
  generatedAt: string;
  isBinding: false;
};

export function text(value: unknown): string {
  return String(value ?? '').trim();
}

export function normalizeKey(value: string): string {
  return text(value)
    .toLocaleLowerCase('tr-TR')
    .replace(/[/\\|]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_');
}

export function observationDedupeKey(jobId: string): string {
  return `job:${text(jobId)}`;
}

export function isJobValidlyClosed(job: Record<string, unknown>): boolean {
  const status = text(job.status);
  return job.completedAt != null || status === 'completed';
}

const VERIFIED_PAYMENT_STATES = new Set([
  'paid_held',
  'provider_release_approved',
  'released',
  'completed',
  'partially_refunded',
]);

export function isPaymentVerified(payment: Record<string, unknown> | null): boolean {
  if (!payment) return false;
  const state = text(payment.state);
  return VERIFIED_PAYMENT_STATES.has(state);
}

export function canRecordObservation(params: {
  job: Record<string, unknown>;
  payment: Record<string, unknown> | null;
  hasOpenDispute?: boolean;
  hasSeriousQualityDispute?: boolean;
  hasFraudAlert?: boolean;
  category?: string;
  city?: string;
  customerTotalMinor?: number;
}): { ok: boolean; reason?: string } {
  if (!isJobValidlyClosed(params.job)) {
    return { ok: false, reason: 'job_not_closed' };
  }
  if (!isPaymentVerified(params.payment)) {
    return { ok: false, reason: 'payment_not_verified' };
  }
  if (params.hasOpenDispute) {
    return { ok: false, reason: 'open_dispute' };
  }
  if (params.hasSeriousQualityDispute) {
    return { ok: false, reason: 'serious_quality_dispute' };
  }
  if (params.hasFraudAlert) {
    return { ok: false, reason: 'fraud_alert' };
  }
  const category = text(params.category ?? params.job.category);
  const city = text(params.city ?? params.job.city ?? params.job.serviceCity);
  if (!category || !city) {
    return { ok: false, reason: 'missing_category_location' };
  }
  const total = Number(params.customerTotalMinor ?? params.job.customerTotalMinor ?? 0);
  if (!Number.isFinite(total) || total <= 0) {
    return { ok: false, reason: 'missing_price' };
  }
  return { ok: true };
}

export function observationWeight(obs: PriceObservationInput): number {
  let weight = 1;
  if (obs.isCorrection) weight *= 0.25;
  if (obs.isGoodwill) weight *= 0.35;
  if (obs.isEmergency) weight *= 0.6;
  if (obs.isBundled) weight *= 0.5;
  if (obs.weight != null && Number.isFinite(obs.weight)) weight *= obs.weight;
  return Math.max(0.05, weight);
}

export function detectOutlierIndices(values: number[]): Set<number> {
  if (values.length < 4) return new Set();
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = percentile(sorted, 25);
  const q3 = percentile(sorted, 75);
  const iqr = q3 - q1;
  const lower = q1 - 1.5 * iqr;
  const upper = q3 + 1.5 * iqr;
  const outliers = new Set<number>();
  values.forEach((v, i) => {
    if (v < lower || v > upper) outliers.add(i);
  });
  return outliers;
}

function percentile(sorted: number[], p: number): number {
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function weightedMedian(values: number[], weights: number[]): number {
  if (values.length === 0) return 0;
  const pairs = values.map((v, i) => ({ v, w: weights[i] ?? 1 }));
  pairs.sort((a, b) => a.v - b.v);
  const total = pairs.reduce((s, p) => s + p.w, 0);
  let acc = 0;
  for (const p of pairs) {
    acc += p.w;
    if (acc >= total / 2) return p.v;
  }
  return pairs[pairs.length - 1].v;
}

export function computeRobustEstimate(params: {
  observations: PriceObservationInput[];
  segmentTier: SegmentTier;
  geographicBasis: string;
  scopeBasis: string;
  adminProvisional?: { minMinor: number; maxMinor: number } | null;
  now?: Date;
}): PriceEstimateResult {
  const now = params.now ?? new Date();
  const raw = params.observations.filter((o) => o.customerTotalMinor > 0);
  const excludedCount = 0;
  let working = raw.map((o) => ({
    value: o.customerTotalMinor,
    weight: observationWeight(o) * recencyWeight(o.completedAt, now),
  }));

  const values = working.map((w) => w.value);
  const outlierIdx = detectOutlierIndices(values);
  const outlierCount = outlierIdx.size;
  working = working.filter((_, i) => !outlierIdx.has(i));

  const sampleCount = working.length;
  if (params.adminProvisional && sampleCount < 3) {
    return buildEstimate({
      minMinor: params.adminProvisional.minMinor,
      maxMinor: params.adminProvisional.maxMinor,
      typicalMinor: Math.round((params.adminProvisional.minMinor + params.adminProvisional.maxMinor) / 2),
      confidenceLevel: 'initial_estimate',
      sampleCount,
      outlierCount,
      excludedCount,
      segmentTier: 'admin_provisional',
      geographicBasis: params.geographicBasis,
      scopeBasis: params.scopeBasis,
      now,
    });
  }

  if (sampleCount === 0) {
    return buildEstimate({
      minMinor: 0,
      maxMinor: 0,
      typicalMinor: null,
      confidenceLevel: 'insufficient_data',
      sampleCount: 0,
      outlierCount,
      excludedCount,
      segmentTier: params.segmentTier,
      geographicBasis: params.geographicBasis,
      scopeBasis: params.scopeBasis,
      now,
      sparse: true,
    });
  }

  const weights = working.map((w) => w.weight);
  const vals = working.map((w) => w.value);
  const med = weightedMedian(vals, weights);
  const sorted = [...vals].sort((a, b) => a - b);
  const p10 = percentile(sorted, 10);
  const p90 = percentile(sorted, 90);
  const dispersion = med > 0 ? (p90 - p10) / med : 2;
  const confidence = confidenceFromSample(sampleCount, dispersion, params.segmentTier);
  const widen = confidence === 'insufficient_data' || confidence === 'initial_estimate' ? 1.35 : 1.15;
  let minMinor = Math.max(0, Math.round(Math.min(p10, med * 0.85) * (confidence === 'high_confidence' ? 1 : widen)));
  let maxMinor = Math.max(minMinor + 100, Math.round(Math.max(p90, med * 1.15) * widen));
  if (sampleCount < 5) {
    const center = Math.round((minMinor + maxMinor) / 2);
    const halfWidth = Math.max(
      (maxMinor - minMinor) / 2,
      Math.round(med * 0.2),
    );
    const sparseBoost = (6 - sampleCount) / 2;
    const boostedHalf = Math.round(halfWidth * sparseBoost);
    minMinor = Math.max(0, center - boostedHalf);
    maxMinor = center + boostedHalf;
  }

  return buildEstimate({
    minMinor,
    maxMinor,
    typicalMinor: Math.round(med),
    confidenceLevel: confidence,
    sampleCount,
    outlierCount,
    excludedCount,
    segmentTier: params.segmentTier,
    geographicBasis: params.geographicBasis,
    scopeBasis: params.scopeBasis,
    now,
    sparse: sampleCount < 5,
  });
}

function recencyWeight(completedAt: Date | undefined, now: Date): number {
  if (!completedAt) return 1;
  const days = (now.getTime() - completedAt.getTime()) / 86_400_000;
  if (days <= 30) return 1.2;
  if (days <= 90) return 1;
  if (days <= 180) return 0.85;
  return 0.7;
}

function confidenceFromSample(
  n: number,
  dispersion: number,
  tier: SegmentTier,
): ConfidenceLevel {
  if (n < 3) return 'insufficient_data';
  if (n < 8) return 'initial_estimate';
  if (n >= 20 && dispersion < 0.45 && tier !== 'national') return 'high_confidence';
  if (n >= 10 && dispersion < 0.7) return 'medium_confidence';
  return 'initial_estimate';
}

function sampleSizeBand(n: number): string {
  if (n === 0) return '0';
  if (n < 5) return '1-4';
  if (n < 15) return '5-14';
  if (n < 30) return '15-29';
  return '30+';
}

function buildEstimate(params: {
  minMinor: number;
  maxMinor: number;
  typicalMinor: number | null;
  confidenceLevel: ConfidenceLevel;
  sampleCount: number;
  outlierCount: number;
  excludedCount: number;
  segmentTier: SegmentTier;
  geographicBasis: string;
  scopeBasis: string;
  now: Date;
  sparse?: boolean;
}): PriceEstimateResult {
  const minTry = Math.round(params.minMinor / 100);
  const maxTry = Math.round(params.maxMinor / 100);
  let explanation = 'Bu tahmin, bölgenizde tamamlanan benzer Cleanza işlerine göre hesaplanmıştır.';
  if (params.segmentTier === 'national') {
    explanation = 'Bu tahmin, ülke genelindeki doğrulanmış benzer işlere göre hesaplanmıştır.';
  } else if (params.sparse || params.confidenceLevel === 'insufficient_data') {
    explanation = 'Bu bölgede henüz sınırlı veri bulunduğu için fiyat aralığı geniş olabilir.';
  }
  const exclusions = [
    'Fiyat; alanın büyüklüğü, mevcut durum, kullanılacak malzeme, işçilik süresi ve ek işlemlere göre değişebilir.',
    'Net fiyat, inceleme veya keşif sonrasında belirlenir.',
  ];
  return {
    estimatedMinMinor: params.minMinor,
    estimatedMaxMinor: params.maxMinor,
    typicalPriceMinor: params.typicalMinor,
    currency: CURRENCY,
    confidenceLevel: params.confidenceLevel,
    sampleSizeBand: sampleSizeBand(params.sampleCount),
    geographicBasis: params.geographicBasis,
    scopeBasis: params.scopeBasis,
    estimateExplanation: explanation,
    exclusions,
    modelVersion: PRICE_MODEL_VERSION,
    segmentTier: params.segmentTier,
    sampleCount: params.sampleCount,
    outlierCount: params.outlierCount,
    excludedCount: params.excludedCount,
    generatedAt: params.now.toISOString(),
    isBinding: false,
  };
}

export function classifyOffer(
  offerMinor: number,
  estimate: Pick<PriceEstimateResult, 'estimatedMinMinor' | 'estimatedMaxMinor' | 'confidenceLevel'>,
): OfferRangeClassification {
  if (estimate.confidenceLevel === 'insufficient_data' || estimate.estimatedMaxMinor <= 0) {
    return 'insufficient_data';
  }
  const margin = Math.round((estimate.estimatedMaxMinor - estimate.estimatedMinMinor) * 0.15);
  const low = estimate.estimatedMinMinor - margin;
  const high = estimate.estimatedMaxMinor + margin;
  if (offerMinor < low) return 'below_expected_range';
  if (offerMinor > high) return 'above_expected_range';
  return 'within_expected_range';
}

export function customerOfferLabel(classification: OfferRangeClassification): string | null {
  switch (classification) {
    case 'within_expected_range': return 'Tahmini aralıkta';
    case 'below_expected_range': return 'Uygun fiyat';
    case 'above_expected_range': return 'Tahmini aralığın üzerinde';
    default: return null;
  }
}

export function evaluateFixedPriceCandidate(stats: {
  sampleCount: number;
  dispersion: number;
  correctionRate: number;
  disputeRate: number;
  durationVariance: number;
}): { status: FixedPriceCandidateStatus; ready: boolean } {
  if (stats.sampleCount < 15) {
    return { status: 'collecting_data', ready: false };
  }
  const stable = stats.dispersion < 0.35
    && stats.correctionRate < 0.08
    && stats.disputeRate < 0.05
    && stats.durationVariance < 0.4;
  if (!stable) return { status: 'collecting_data', ready: false };
  if (stats.sampleCount >= 25) return { status: 'review_ready', ready: true };
  return { status: 'collecting_data', ready: false };
}

export function canAutoActivateFixedPrice(): boolean {
  return false;
}

export type CampaignValidationContext = {
  customerId: string;
  category: string;
  city: string;
  district?: string;
  orderMinor: number;
  now?: Date;
  priorRedemptions?: number;
  customerRedemptions?: number;
  budgetRemainingMinor?: number;
  stopLossBreached?: boolean;
};

export function validateCampaignEligibilityCore(
  campaign: Record<string, unknown>,
  ctx: CampaignValidationContext,
): { ok: boolean; reason?: string; discountMinor?: number } {
  if (text(campaign.status) !== 'active' || campaign.approvalStatus !== 'approved') {
    return { ok: false, reason: 'campaign_not_active' };
  }
  const now = ctx.now ?? new Date();
  const start = campaign.startAt ? new Date(String(campaign.startAt)) : null;
  const end = campaign.endAt ? new Date(String(campaign.endAt)) : null;
  if (start && now < start) return { ok: false, reason: 'campaign_not_started' };
  if (end && now > end) return { ok: false, reason: 'campaign_expired' };
  if (ctx.stopLossBreached) return { ok: false, reason: 'stop_loss_breached' };
  const budget = Number(campaign.budgetMinor ?? 0);
  const spent = Number(campaign.spentMinor ?? 0);
  if (budget > 0 && spent >= budget) return { ok: false, reason: 'budget_exhausted' };
  if (ctx.budgetRemainingMinor != null && ctx.budgetRemainingMinor <= 0) {
    return { ok: false, reason: 'budget_exhausted' };
  }
  const minOrder = Number(campaign.minimumOrderMinor ?? 0);
  if (ctx.orderMinor < minOrder) return { ok: false, reason: 'below_minimum_order' };
  const maxUses = Number(campaign.usageLimit ?? 0);
  if (maxUses > 0 && (ctx.priorRedemptions ?? 0) >= maxUses) {
    return { ok: false, reason: 'usage_limit_reached' };
  }
  const customerLimit = Number(campaign.customerLimit ?? 0);
  if (customerLimit > 0 && (ctx.customerRedemptions ?? 0) >= customerLimit) {
    return { ok: false, reason: 'customer_limit_reached' };
  }
  const categories = Array.isArray(campaign.eligibleCategories)
    ? (campaign.eligibleCategories as string[])
    : [];
  if (categories.length && !categories.map(normalizeKey).includes(normalizeKey(ctx.category))) {
    return { ok: false, reason: 'category_ineligible' };
  }
  const maxDiscount = Number(campaign.maximumDiscountMinor ?? 0);
  const pct = Number(campaign.discountPercent ?? 0);
  let discountMinor = maxDiscount;
  if (pct > 0) discountMinor = Math.min(maxDiscount || ctx.orderMinor, Math.round(ctx.orderMinor * pct / 100));
  if (discountMinor <= 0) return { ok: false, reason: 'no_discount' };
  if (discountMinor >= ctx.orderMinor) return { ok: false, reason: 'negative_price' };
  return { ok: true, discountMinor };
}

export function validateReferralCore(params: {
  referrerId: string;
  referredId: string;
  relationshipExists?: boolean;
  jobCompleted?: boolean;
  rewardIssued?: boolean;
}): { ok: boolean; reason?: string } {
  if (params.referrerId === params.referredId) {
    return { ok: false, reason: 'self_referral' };
  }
  if (params.relationshipExists && params.rewardIssued) {
    return { ok: false, reason: 'reward_already_issued' };
  }
  if (!params.jobCompleted) {
    return { ok: false, reason: 'qualifying_job_not_complete' };
  }
  return { ok: true };
}

const PRIVATE_FIELDS = new Set([
  'providerNetMinor',
  'platformFee',
  'margin',
  'outlierThreshold',
  'internalNotes',
  'modelWeights',
  'percentileRaw',
  'competitorOffers',
  'observationIds',
  'fraudFlags',
]);

export function sanitizeCustomerPriceProjection<T extends Record<string, unknown>>(data: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (PRIVATE_FIELDS.has(k)) continue;
    out[k] = v;
  }
  out.isBinding = false;
  return out as T;
}

export function sanitizeProviderPriceProjection<T extends Record<string, unknown>>(data: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (PRIVATE_FIELDS.has(k) || k === 'customerPaymentMethod') continue;
    out[k] = v;
  }
  return out as T;
}

export function formatTryRange(minMinor: number, maxMinor: number): string {
  const min = Math.round(minMinor / 100).toLocaleString('tr-TR');
  const max = Math.round(maxMinor / 100).toLocaleString('tr-TR');
  return `${min} TL – ${max} TL`;
}

export function segmentKey(params: {
  category: string;
  subcategory?: string;
  city: string;
  district?: string;
  tier: SegmentTier;
}): string {
  const parts = [
    normalizeKey(params.tier),
    normalizeKey(params.category),
    normalizeKey(params.subcategory || 'genel'),
    normalizeKey(params.city),
  ];
  if (params.district && params.tier === 'district_detailed') {
    parts.push(normalizeKey(params.district));
  }
  return parts.join('|');
}
