/**
 * Phase 17 — dynamic price learning, estimates and growth authoritative callables.
 */
import { randomUUID } from 'crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertEnvironmentIsolation } from '../admin/admin_control_center';
import {
  assertStaffPermission,
  loadStaffContext,
  writeStaffAudit,
} from '../admin/staff_permissions';
import { adminFirestore } from '../test_accounts/admin_sdk';
import {
  PRICE_MODEL_VERSION,
  canAutoActivateFixedPrice,
  canRecordObservation,
  classifyOffer,
  computeRobustEstimate,
  formatTryRange,
  observationDedupeKey,
  observationWeight,
  sanitizeCustomerPriceProjection,
  sanitizeProviderPriceProjection,
  segmentKey,
  text,
  validateCampaignEligibilityCore,
  validateReferralCore,
  type Environment,
  type PriceObservationInput,
  type SegmentTier,
} from './pricing_core';

type Json = Record<string, unknown>;

const db = () => adminFirestore();
const MAX_QUERY = 50;

function correlationId(prefix = 'pr'): string {
  return `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function requestEnvironment(request: CallableRequest, ctxEnvironment?: Environment): Environment {
  const fromRequest = text(request.data?.environment);
  if (fromRequest === 'live' || fromRequest === 'sandbox') return fromRequest;
  if (text(request.data?.testRunId)) return 'sandbox';
  return ctxEnvironment === 'live' ? 'live' : 'sandbox';
}

function boundedLimit(value: unknown): number {
  const n = Number(value ?? 25);
  if (!Number.isFinite(n) || n < 1) return 25;
  return Math.min(MAX_QUERY, Math.floor(n));
}

async function loadJob(jobId: string): Promise<Json> {
  const snap = await db().collection('jobs').doc(jobId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  return { id: jobId, ...(snap.data() as Json) };
}

async function loadPayment(paymentId: string): Promise<Json | null> {
  if (!paymentId) return null;
  const snap = await db().collection('payments').doc(paymentId).get();
  return snap.exists ? { id: paymentId, ...(snap.data() as Json) } : null;
}

async function writePricingAudit(entry: Json): Promise<string> {
  const ref = db().collection('pricing_audit_events').doc();
  await ref.set({
    ...entry,
    eventId: ref.id,
    serverTimestamp: FieldValue.serverTimestamp(),
  });
  return ref.id;
}

async function hasOpenDisputeForJob(jobId: string): Promise<boolean> {
  const snap = await db().collection('dispute_cases')
    .where('jobId', '==', jobId)
    .limit(10)
    .get();
  return snap.docs.some((d) => !['resolved', 'closed'].includes(text(d.data()?.status)));
}

async function loadObservationsForSegment(params: {
  category: string;
  subcategory?: string;
  city: string;
  district?: string;
  environment: Environment;
  testRunId?: string;
  tier: SegmentTier;
  limit?: number;
}): Promise<PriceObservationInput[]> {
  let query = db().collection('price_observations')
    .where('category', '==', params.category)
    .where('status', '==', 'active')
    .limit(params.limit ?? 100);
  if (params.environment === 'sandbox' && params.testRunId) {
    query = query.where('testRunId', '==', params.testRunId);
  }
  const snap = await query.get();
  const normCity = text(params.city).toLocaleLowerCase('tr-TR');
  const normDistrict = text(params.district).toLocaleLowerCase('tr-TR');
  const normSub = text(params.subcategory || 'genel').toLocaleLowerCase('tr-TR');

  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Json) } as Json))
    .filter((row) => {
      if (params.environment === 'live' && row.isTestData === true) return false;
      const city = text(row.city).toLocaleLowerCase('tr-TR');
      if (params.tier === 'national') return true;
      if (city !== normCity) return false;
      if (params.tier === 'district_detailed') {
        return text(row.district).toLocaleLowerCase('tr-TR') === normDistrict
          && text(row.subcategory || 'genel').toLocaleLowerCase('tr-TR') === normSub;
      }
      if (params.tier === 'city_detailed') {
        return text(row.subcategory || 'genel').toLocaleLowerCase('tr-TR') === normSub;
      }
      return true;
    })
    .map((row) => ({
      jobId: text(row.sourceJobId),
      customerTotalMinor: Number(row.customerTotalMinor ?? 0),
      providerNetMinor: Number(row.providerNetMinor ?? 0) || undefined,
      category: text(row.category),
      subcategory: text(row.subcategory) || undefined,
      city: text(row.city),
      district: text(row.district) || undefined,
      completedAt: row.completedAt instanceof Timestamp ? row.completedAt.toDate() : undefined,
      isCorrection: row.isCorrection === true,
      isGoodwill: row.isGoodwill === true,
      isEmergency: row.isEmergency === true,
      isBundled: row.isBundled === true,
      weight: Number(row.weight ?? 1),
    }));
}

async function pickBestSegment(params: {
  category: string;
  subcategory?: string;
  city: string;
  district?: string;
  environment: Environment;
  testRunId?: string;
}): Promise<{ tier: SegmentTier; observations: PriceObservationInput[]; geographicBasis: string; scopeBasis: string }> {
  const tiers: Array<{ tier: SegmentTier; basis: string; min: number }> = [
    { tier: 'district_detailed', basis: `${params.city} / ${params.district || 'genel'}`, min: 8 },
    { tier: 'city_detailed', basis: params.city, min: 10 },
    { tier: 'city_broad', basis: params.city, min: 6 },
    { tier: 'national', basis: 'Türkiye', min: 5 },
  ];
  for (const t of tiers) {
    const observations = await loadObservationsForSegment({ ...params, tier: t.tier });
    if (observations.length >= t.min) {
      return {
        tier: t.tier,
        observations,
        geographicBasis: t.basis,
        scopeBasis: `${params.category}${params.subcategory ? ` / ${params.subcategory}` : ''}`,
      };
    }
  }
  const observations = await loadObservationsForSegment({ ...params, tier: 'national' });
  return {
    tier: observations.length ? 'national' : 'national',
    observations,
    geographicBasis: 'Türkiye',
    scopeBasis: params.category,
  };
}

export async function recordVerifiedPriceObservationHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'pricing.manage');
  const jobId = text(request.data?.jobId);
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');
  const job = await loadJob(jobId);
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId || text(job.testRunId);
  assertEnvironmentIsolation(job, environment, testRunId);

  const payment = await loadPayment(text(job.paymentIntentId));
  const openDispute = await hasOpenDisputeForJob(jobId);
  const customerTotalMinor = Number(
    request.data?.customerTotalMinor ?? payment?.customerTotalMinor ?? job.customerTotalMinor ?? 0,
  );
  const eligibility = canRecordObservation({
    job,
    payment,
    hasOpenDispute: openDispute,
    hasSeriousQualityDispute: request.data?.hasSeriousQualityDispute === true,
    hasFraudAlert: request.data?.hasFraudAlert === true,
    category: text(job.category),
    city: text(job.city ?? job.serviceCity),
    customerTotalMinor,
  });
  if (!eligibility.ok) {
    throw new HttpsError('failed-precondition', 'Bu iş fiyat gözlemi için uygun değil.');
  }

  const dedupeKey = observationDedupeKey(jobId);
  const dup = await db().collection('price_observations').where('dedupeKey', '==', dedupeKey).limit(1).get();
  if (!dup.empty) {
    return { ok: true, idempotent: true, observationId: dup.docs[0].id };
  }

  const corr = correlationId();
  const ref = db().collection('price_observations').doc();
  const obsInput: PriceObservationInput = {
    jobId,
    customerTotalMinor,
    providerNetMinor: Number(payment?.providerPayoutAmount ?? job.providerAmount ?? 0) * 100 || undefined,
    category: text(job.category),
    subcategory: text(job.subcategory) || undefined,
    city: text(job.city ?? job.serviceCity),
    district: text(job.district ?? job.serviceDistrict) || undefined,
    completedAt: job.completedAt instanceof Timestamp ? job.completedAt.toDate() : new Date(),
    isCorrection: job.isCorrectionJob === true,
    isEmergency: job.isEmergency === true,
  };
  await ref.set({
    observationId: ref.id,
    dedupeKey,
    sourceJobId: jobId,
    sourcePaymentId: text(job.paymentIntentId) || null,
    customerTotalMinor,
    providerNetMinor: obsInput.providerNetMinor ?? null,
    category: obsInput.category,
    subcategory: obsInput.subcategory ?? null,
    city: obsInput.city,
    district: obsInput.district ?? null,
    scopeAttributes: request.data?.scopeAttributes ?? null,
    weight: observationWeight(obsInput),
    status: 'active',
    modelVersion: PRICE_MODEL_VERSION,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: text(testRunId) || null,
    correlationId: corr,
    createdAt: FieldValue.serverTimestamp(),
  });
  await writePricingAudit({
    action: 'price_observation_recorded',
    observationId: ref.id,
    jobId,
    actorId: ctx.staffId,
    correlationId: corr,
    environment,
    testRunId: text(testRunId) || null,
  });
  return { ok: true, observationId: ref.id, correlationId: corr };
}

export async function calculatePriceEstimateHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'pricing.read');
  return buildEstimateResponse(request, ctx);
}

async function buildEstimateResponse(request: CallableRequest, ctx?: { environment: Environment; testRunId?: string }) {
  const category = text(request.data?.category);
  const city = text(request.data?.city);
  if (!category || !city) throw new HttpsError('invalid-argument', 'Kategori ve şehir gerekli.');
  // Apps up to 1.0.15 label every customer request 'sandbox'; only a test run is one.
  const environment = ctx || text(request.data?.testRunId) ? requestEnvironment(request, ctx?.environment) : 'live';
  const testRunId = text(request.data?.testRunId) || ctx?.testRunId;
  const subcategory = text(request.data?.subcategory) || undefined;
  const district = text(request.data?.district) || undefined;
  const isLargeUncertain = request.data?.isLargeUncertain === true;

  const picked = await pickBestSegment({ category, subcategory, city, district, environment, testRunId });
  let adminProvisional: { minMinor: number; maxMinor: number } | null = null;
  const segId = segmentKey({ category, subcategory, city, district, tier: picked.tier });
  const segSnap = await db().collection('price_market_segments').doc(segId).get();
  if (segSnap.exists) {
    const seg = segSnap.data() as Json;
    const minMinor = Number(seg.provisionalMinMinor ?? 0);
    const maxMinor = Number(seg.provisionalMaxMinor ?? 0);
    if (minMinor > 0 && maxMinor > minMinor) adminProvisional = { minMinor, maxMinor };
  }

  const estimate = computeRobustEstimate({
    observations: picked.observations,
    segmentTier: picked.tier,
    geographicBasis: picked.geographicBasis,
    scopeBasis: picked.scopeBasis,
    adminProvisional,
  });

  if (isLargeUncertain && estimate.estimatedMaxMinor > 0) {
    estimate.estimatedMaxMinor = Math.round(estimate.estimatedMaxMinor * 1.5);
    estimate.estimatedMinMinor = Math.round(estimate.estimatedMinMinor * 0.85);
    estimate.estimateExplanation = 'Bu iş kapsamı geniş veya belirsiz olabilir; keşif veya fotoğraf incelemesi sonrası net fiyat belirlenir.';
    estimate.exclusions.push('Keşif veya fotoğraf incelemesi gerekebilir.');
  }

  const estimateRef = db().collection('price_estimates').doc();
  await estimateRef.set({
    estimateId: estimateRef.id,
    segmentKey: segId,
    ...estimate,
    category,
    subcategory: subcategory ?? null,
    city,
    district: district ?? null,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: text(testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
  });

  return { estimate, estimateId: estimateRef.id, segmentTier: picked.tier };
}

export async function getCustomerPriceEstimateHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const result = await buildEstimateResponse(request);
  const est = result.estimate;
  return sanitizeCustomerPriceProjection({
    estimatedMinMinor: est.estimatedMinMinor,
    estimatedMaxMinor: est.estimatedMaxMinor,
    estimatedRangeText: formatTryRange(est.estimatedMinMinor, est.estimatedMaxMinor),
    typicalPriceMinor: est.typicalPriceMinor,
    currency: est.currency,
    confidenceLevel: est.confidenceLevel,
    estimateExplanation: est.estimateExplanation,
    exclusions: est.exclusions,
    requiresDiscovery: request.data?.isLargeUncertain === true,
    requiresPhotoReview: request.data?.requiresPhotoReview === true,
    isBinding: false,
    generatedAt: est.generatedAt,
  });
}

export async function getProviderPriceGuidanceHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const result = await buildEstimateResponse(request);
  const offerMinor = Number(request.data?.offerAmountMinor ?? 0);
  const classification = offerMinor > 0
    ? classifyOffer(offerMinor, result.estimate)
    : 'insufficient_data';
  return sanitizeProviderPriceProjection({
    estimatedRangeText: formatTryRange(result.estimate.estimatedMinMinor, result.estimate.estimatedMaxMinor),
    confidenceLevel: result.estimate.confidenceLevel,
    offerClassification: classification,
    requiresExplanation: classification === 'above_expected_range' || classification === 'below_expected_range',
    requiresDiscovery: request.data?.isLargeUncertain === true,
    scopeBasis: result.estimate.scopeBasis,
    geographicBasis: result.estimate.geographicBasis,
  });
}

export async function getAdminPriceSegmentsHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'pricing.read');
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  let query = db().collection('price_market_segments').limit(boundedLimit(request.data?.limit));
  if (environment === 'sandbox' && testRunId) {
    query = query.where('testRunId', '==', testRunId);
  }
  const snap = await query.get();
  return {
    segments: snap.docs.map((d) => {
      const row = d.data() as Json;
      return {
        segmentId: d.id,
        category: row.category,
        city: row.city,
        district: row.district,
        sampleCount: row.sampleCount ?? 0,
        confidenceLevel: row.confidenceLevel,
        status: row.status ?? 'active',
      };
    }),
  };
}

export async function getAdminPriceSegmentDetailHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'pricing.read');
  const segmentId = text(request.data?.segmentId);
  if (!segmentId) throw new HttpsError('invalid-argument', 'Segment gerekli.');
  const snap = await db().collection('price_market_segments').doc(segmentId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Segment bulunamadı.');
  const row = snap.data() as Json;
  return {
    segment: row,
    recommendedAction: Number(row.sampleCount ?? 0) < 8 ? 'collect_more_data' : 'review_estimate',
  };
}

export async function reviewPriceOutlierHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'pricing.outliers.review');
  const observationId = text(request.data?.observationId);
  const action = text(request.data?.action);
  const reason = text(request.data?.reason);
  if (!observationId || !action || !reason) {
    throw new HttpsError('invalid-argument', 'Gözlem, işlem ve neden gerekli.');
  }
  const ref = db().collection('price_observations').doc(observationId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Gözlem bulunamadı.');
  const corr = correlationId();
  const reviewRef = db().collection('price_outlier_reviews').doc();
  await reviewRef.set({
    reviewId: reviewRef.id,
    observationId,
    action,
    reason,
    actorStaffId: ctx.staffId,
    correlationId: corr,
    environment: requestEnvironment(request, ctx.environment),
    isTestData: requestEnvironment(request, ctx.environment) === 'sandbox',
    testRunId: ctx.testRunId || null,
    createdAt: FieldValue.serverTimestamp(),
    immutable: true,
  });
  if (action === 'exclude') {
    await ref.set({ status: 'excluded', excludedReason: reason, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  }
  await writePricingAudit({
    action: 'price_outlier_reviewed',
    observationId,
    reviewId: reviewRef.id,
    actorId: ctx.staffId,
    reason,
    correlationId: corr,
  });
  return { ok: true, reviewId: reviewRef.id, correlationId: corr };
}

export async function getFixedPriceCandidatesHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'pricing.fixed_packages.manage');
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  let query = db().collection('fixed_price_candidates').limit(boundedLimit(request.data?.limit));
  if (environment === 'sandbox' && testRunId) query = query.where('testRunId', '==', testRunId);
  const snap = await query.get();
  return { candidates: snap.docs.map((d) => ({ candidateId: d.id, ...(d.data() as Json) })) };
}

export async function approveFixedPricePilotHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'pricing.fixed_packages.manage');
  if (canAutoActivateFixedPrice()) {
    throw new HttpsError('failed-precondition', 'Otomatik aktivasyon yasak.');
  }
  const candidateId = text(request.data?.candidateId);
  const reason = text(request.data?.reason);
  const customerPriceMinor = Number(request.data?.customerPriceMinor ?? 0);
  const providerNetMinor = Number(request.data?.providerNetMinor ?? 0);
  if (!candidateId || !reason || customerPriceMinor <= 0 || providerNetMinor <= 0) {
    throw new HttpsError('invalid-argument', 'Aday, neden ve fiyatlar gerekli.');
  }
  const candRef = db().collection('fixed_price_candidates').doc(candidateId);
  const candSnap = await candRef.get();
  if (!candSnap.exists) throw new HttpsError('not-found', 'Aday bulunamadı.');
  const cand = candSnap.data() as Json;
  const corr = correlationId();
  const pkgRef = db().collection('fixed_price_packages').doc();
  await pkgRef.set({
    packageId: pkgRef.id,
    candidateId,
    category: cand.category,
    city: cand.city,
    district: cand.district ?? null,
    customerPriceMinor,
    providerNetMinor,
    status: 'active',
    scopeIncluded: request.data?.scopeIncluded ?? [],
    scopeExcluded: request.data?.scopeExcluded ?? [],
    approvalReason: reason,
    approvedBy: ctx.staffId,
    environment: text(cand.environment) === 'live' ? 'live' : 'sandbox',
    isTestData: cand.isTestData === true,
    testRunId: text(cand.testRunId) || null,
    correlationId: corr,
    createdAt: FieldValue.serverTimestamp(),
    immutable: true,
  });
  await candRef.set({ status: 'approved_for_pilot', packageId: pkgRef.id, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await writePricingAudit({ action: 'fixed_price_pilot_approved', candidateId, packageId: pkgRef.id, actorId: ctx.staffId, reason, correlationId: corr });
  return { ok: true, packageId: pkgRef.id, correlationId: corr };
}

export async function pauseFixedPricePackageHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'pricing.fixed_packages.manage');
  const packageId = text(request.data?.packageId);
  const reason = text(request.data?.reason);
  if (!packageId || !reason) throw new HttpsError('invalid-argument', 'Paket ve neden gerekli.');
  const corr = correlationId();
  await db().collection('fixed_price_packages').doc(packageId).set({
    status: 'paused',
    pausedAt: FieldValue.serverTimestamp(),
    pausedBy: ctx.staffId,
    pauseReason: reason,
    correlationId: corr,
  }, { merge: true });
  await writePricingAudit({ action: 'fixed_price_package_paused', packageId, actorId: ctx.staffId, reason, correlationId: corr });
  return { ok: true, correlationId: corr };
}

export async function createCampaignHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'campaigns.manage');
  const name = text(request.data?.name);
  const campaignType = text(request.data?.campaignType);
  if (!name || !campaignType) throw new HttpsError('invalid-argument', 'Kampanya bilgileri eksik.');
  const environment = requestEnvironment(request, ctx.environment);
  const corr = correlationId();
  const ref = db().collection('campaign_definitions').doc();
  await ref.set({
    campaignId: ref.id,
    name,
    campaignType,
    status: 'draft',
    approvalStatus: 'pending',
    budgetMinor: Number(request.data?.budgetMinor ?? 0),
    spentMinor: 0,
    stopLossLimitMinor: Number(request.data?.stopLossLimitMinor ?? 0),
    minimumOrderMinor: Number(request.data?.minimumOrderMinor ?? 0),
    maximumDiscountMinor: Number(request.data?.maximumDiscountMinor ?? 0),
    discountPercent: Number(request.data?.discountPercent ?? 0),
    usageLimit: Number(request.data?.usageLimit ?? 0),
    customerLimit: Number(request.data?.customerLimit ?? 1),
    eligibleCategories: request.data?.eligibleCategories ?? [],
    eligibleCities: request.data?.eligibleCities ?? [],
    startAt: request.data?.startAt ?? null,
    endAt: request.data?.endAt ?? null,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: ctx.testRunId || text(request.data?.testRunId) || null,
    createdBy: ctx.staffId,
    correlationId: corr,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, campaignId: ref.id, correlationId: corr };
}

export async function updateCampaignHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'campaigns.manage');
  const campaignId = text(request.data?.campaignId);
  const reason = text(request.data?.reason);
  if (!campaignId || !reason) throw new HttpsError('invalid-argument', 'Kampanya ve neden gerekli.');
  const ref = db().collection('campaign_definitions').doc(campaignId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Kampanya bulunamadı.');
  const before = snap.data() as Json;
  const patch: Json = { updatedAt: FieldValue.serverTimestamp(), updateReason: reason };
  for (const key of ['budgetMinor', 'maximumDiscountMinor', 'usageLimit', 'endAt', 'stopLossLimitMinor']) {
    if (request.data?.[key] != null) patch[key] = request.data[key];
  }
  const corr = correlationId();
  await ref.set(patch, { merge: true });
  await writePricingAudit({ action: 'campaign_updated', campaignId, before, after: patch, actorId: ctx.staffId, reason, correlationId: corr });
  return { ok: true, correlationId: corr };
}

export async function approveCampaignHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'campaigns.approve');
  const campaignId = text(request.data?.campaignId);
  const reason = text(request.data?.reason);
  if (!campaignId || !reason) throw new HttpsError('invalid-argument', 'Kampanya ve neden gerekli.');
  const corr = correlationId();
  await db().collection('campaign_definitions').doc(campaignId).set({
    approvalStatus: 'approved',
    status: 'active',
    approvedBy: ctx.staffId,
    approvalReason: reason,
    approvedAt: FieldValue.serverTimestamp(),
    correlationId: corr,
  }, { merge: true });
  await writePricingAudit({ action: 'campaign_approved', campaignId, actorId: ctx.staffId, reason, correlationId: corr });
  return { ok: true, correlationId: corr };
}

export async function validateCampaignEligibilityHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const campaignId = text(request.data?.campaignId);
  if (!campaignId) throw new HttpsError('invalid-argument', 'Kampanya gerekli.');
  const snap = await db().collection('campaign_definitions').doc(campaignId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Kampanya bulunamadı.');
  const campaign = snap.data() as Json;
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId);
  assertEnvironmentIsolation(campaign, environment, testRunId);
  const redemptions = await db().collection('campaign_redemptions')
    .where('campaignId', '==', campaignId)
    .where('customerId', '==', uid)
    .get();
  const result = validateCampaignEligibilityCore(campaign, {
    customerId: uid,
    category: text(request.data?.category),
    city: text(request.data?.city),
    district: text(request.data?.district) || undefined,
    orderMinor: Number(request.data?.orderMinor ?? 0),
    customerRedemptions: redemptions.size,
    priorRedemptions: Number(campaign.redemptionCount ?? 0),
    budgetRemainingMinor: Number(campaign.budgetMinor ?? 0) - Number(campaign.spentMinor ?? 0),
    stopLossBreached: campaign.stopLossBreached === true,
  });
  return result;
}

export async function applyCampaignRedemptionHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const campaignId = text(request.data?.campaignId);
  const jobId = text(request.data?.jobId);
  const idempotencyKey = text(request.data?.idempotencyKey) || `${campaignId}:${uid}:${jobId}`;
  if (!campaignId || !jobId) throw new HttpsError('invalid-argument', 'Kampanya ve iş gerekli.');

  const existing = await db().collection('campaign_redemptions').where('idempotencyKey', '==', idempotencyKey).limit(1).get();
  if (!existing.empty) return { ok: true, idempotent: true, redemptionId: existing.docs[0].id };

  const eligibility = await validateCampaignEligibilityHandler({
    ...request,
    data: { ...request.data, campaignId },
  } as CallableRequest);
  if (!eligibility.ok) throw new HttpsError('failed-precondition', eligibility.reason || 'Kampanya uygulanamaz.');

  const corr = correlationId();
  const ref = db().collection('campaign_redemptions').doc();
  const discountMinor = eligibility.discountMinor ?? 0;
  await ref.set({
    redemptionId: ref.id,
    campaignId,
    jobId,
    customerId: uid,
    discountMinor,
    idempotencyKey,
    environment: requestEnvironment(request),
    isTestData: requestEnvironment(request) === 'sandbox',
    testRunId: text(request.data?.testRunId) || null,
    correlationId: corr,
    createdAt: FieldValue.serverTimestamp(),
  });
  await db().collection('campaign_definitions').doc(campaignId).set({
    spentMinor: FieldValue.increment(discountMinor),
    redemptionCount: FieldValue.increment(1),
  }, { merge: true });
  return { ok: true, redemptionId: ref.id, discountMinor, correlationId: corr };
}

export async function createReferralCodeHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const code = text(request.data?.code) || `CZ${uid.slice(0, 6).toUpperCase()}`;
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId);
  const existing = await db().collection('referral_records')
    .where('referrerId', '==', uid)
    .where('code', '==', code)
    .limit(1)
    .get();
  if (!existing.empty) return { ok: true, code, referralId: existing.docs[0].id };
  const ref = db().collection('referral_records').doc();
  await ref.set({
    referralId: ref.id,
    referrerId: uid,
    code,
    status: 'active',
    rewardStatus: 'pending',
    environment,
    isTestData: environment === 'sandbox',
    testRunId: text(testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, code, referralId: ref.id };
}

export async function validateReferralCodeHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const code = text(request.data?.code);
  if (!code) throw new HttpsError('invalid-argument', 'Kod gerekli.');
  const snap = await db().collection('referral_records').where('code', '==', code).limit(1).get();
  if (snap.empty) throw new HttpsError('not-found', 'Kod bulunamadı.');
  const row = snap.docs[0].data() as Json;
  const check = validateReferralCore({
    referrerId: text(row.referrerId),
    referredId: uid,
    relationshipExists: false,
  });
  if (!check.ok) throw new HttpsError('failed-precondition', check.reason || 'Kod geçersiz.');
  return { ok: true, referrerId: text(row.referrerId) };
}

export async function finalizeReferralRewardHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'campaigns.manage');
  const referralId = text(request.data?.referralId);
  const jobId = text(request.data?.jobId);
  const reason = text(request.data?.reason);
  if (!referralId || !jobId || !reason) throw new HttpsError('invalid-argument', 'Referans bilgileri eksik.');
  const ref = db().collection('referral_records').doc(referralId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Referans bulunamadı.');
  const row = snap.data() as Json;
  const rewardKey = `referral_reward:${referralId}:${jobId}`;
  const dup = await db().collection('campaign_redemptions').where('idempotencyKey', '==', rewardKey).limit(1).get();
  if (!dup.empty) return { ok: true, idempotent: true };
  if (text(row.rewardStatus) === 'issued' && text(row.qualifyingJobId) === jobId) {
    return { ok: true, idempotent: true };
  }
  const job = await loadJob(jobId);
  const check = validateReferralCore({
    referrerId: text(row.referrerId),
    referredId: text(row.referredId ?? job.customerId),
    relationshipExists: true,
    jobCompleted: isJobValidlyClosed(job),
    rewardIssued: text(row.rewardStatus) === 'issued',
  });
  if (!check.ok) throw new HttpsError('failed-precondition', check.reason || 'Ödül verilemez.');
  const corr = correlationId();
  await ref.set({
    rewardStatus: 'issued',
    qualifyingJobId: jobId,
    rewardIssuedAt: FieldValue.serverTimestamp(),
    correlationId: corr,
  }, { merge: true });
  await writePricingAudit({ action: 'referral_reward_finalized', referralId, jobId, actorId: ctx.staffId, reason, correlationId: corr });
  return { ok: true, correlationId: corr };
}

function isJobValidlyClosed(job: Json): boolean {
  return job.completedAt != null || text(job.status) === 'completed';
}

export async function getAdminGrowthOverviewHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'growth.analytics.read');
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  let estQuery = db().collection('price_estimates').limit(100);
  let campQuery = db().collection('campaign_definitions').limit(50);
  if (environment === 'sandbox' && testRunId) {
    estQuery = estQuery.where('testRunId', '==', testRunId);
    campQuery = campQuery.where('testRunId', '==', testRunId);
  }
  const [estimates, campaigns, referrals] = await Promise.all([
    estQuery.get(),
    campQuery.get(),
    db().collection('referral_records').limit(50).get(),
  ]);
  return {
    summary: {
      estimateViews: estimates.size,
      activeCampaigns: campaigns.docs.filter((d) => text((d.data() as Json).status) === 'active').length,
      referralRecords: referrals.size,
      issuedReferralRewards: referrals.docs.filter((d) => text((d.data() as Json).rewardStatus) === 'issued').length,
    },
    environment,
    testRunId: testRunId || null,
  };
}

export const recordVerifiedPriceObservation = onCall(recordVerifiedPriceObservationHandler);
export const calculatePriceEstimate = onCall(calculatePriceEstimateHandler);
export const getCustomerPriceEstimate = onCall(getCustomerPriceEstimateHandler);
export const getProviderPriceGuidance = onCall(getProviderPriceGuidanceHandler);
export const getAdminPriceSegments = onCall(getAdminPriceSegmentsHandler);
export const getAdminPriceSegmentDetail = onCall(getAdminPriceSegmentDetailHandler);
export const reviewPriceOutlier = onCall(reviewPriceOutlierHandler);
export const getFixedPriceCandidates = onCall(getFixedPriceCandidatesHandler);
export const approveFixedPricePilot = onCall(approveFixedPricePilotHandler);
export const pauseFixedPricePackage = onCall(pauseFixedPricePackageHandler);
export const createCampaign = onCall(createCampaignHandler);
export const updateCampaign = onCall(updateCampaignHandler);
export const approveCampaign = onCall(approveCampaignHandler);
export const validateCampaignEligibility = onCall(validateCampaignEligibilityHandler);
export const applyCampaignRedemption = onCall(applyCampaignRedemptionHandler);
export const createReferralCode = onCall(createReferralCodeHandler);
export const validateReferralCode = onCall(validateReferralCodeHandler);
export const finalizeReferralReward = onCall(finalizeReferralRewardHandler);
export const getAdminGrowthOverview = onCall(getAdminGrowthOverviewHandler);
