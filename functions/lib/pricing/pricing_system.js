"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAdminGrowthOverview = exports.finalizeReferralReward = exports.validateReferralCode = exports.createReferralCode = exports.applyCampaignRedemption = exports.validateCampaignEligibility = exports.approveCampaign = exports.updateCampaign = exports.createCampaign = exports.pauseFixedPricePackage = exports.approveFixedPricePilot = exports.getFixedPriceCandidates = exports.reviewPriceOutlier = exports.getAdminPriceSegmentDetail = exports.getAdminPriceSegments = exports.getProviderPriceGuidance = exports.getCustomerPriceEstimate = exports.calculatePriceEstimate = exports.recordVerifiedPriceObservation = void 0;
exports.recordVerifiedPriceObservationHandler = recordVerifiedPriceObservationHandler;
exports.calculatePriceEstimateHandler = calculatePriceEstimateHandler;
exports.getCustomerPriceEstimateHandler = getCustomerPriceEstimateHandler;
exports.getProviderPriceGuidanceHandler = getProviderPriceGuidanceHandler;
exports.getAdminPriceSegmentsHandler = getAdminPriceSegmentsHandler;
exports.getAdminPriceSegmentDetailHandler = getAdminPriceSegmentDetailHandler;
exports.reviewPriceOutlierHandler = reviewPriceOutlierHandler;
exports.getFixedPriceCandidatesHandler = getFixedPriceCandidatesHandler;
exports.approveFixedPricePilotHandler = approveFixedPricePilotHandler;
exports.pauseFixedPricePackageHandler = pauseFixedPricePackageHandler;
exports.createCampaignHandler = createCampaignHandler;
exports.updateCampaignHandler = updateCampaignHandler;
exports.approveCampaignHandler = approveCampaignHandler;
exports.validateCampaignEligibilityHandler = validateCampaignEligibilityHandler;
exports.applyCampaignRedemptionHandler = applyCampaignRedemptionHandler;
exports.createReferralCodeHandler = createReferralCodeHandler;
exports.validateReferralCodeHandler = validateReferralCodeHandler;
exports.finalizeReferralRewardHandler = finalizeReferralRewardHandler;
exports.getAdminGrowthOverviewHandler = getAdminGrowthOverviewHandler;
/**
 * Phase 17 — dynamic price learning, estimates and growth authoritative callables.
 */
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const admin_control_center_1 = require("../admin/admin_control_center");
const staff_permissions_1 = require("../admin/staff_permissions");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const pricing_core_1 = require("./pricing_core");
const db = () => (0, admin_sdk_1.adminFirestore)();
const MAX_QUERY = 50;
function correlationId(prefix = 'pr') {
    return `${prefix}_${(0, crypto_1.randomUUID)().replace(/-/g, '').slice(0, 16)}`;
}
function requestEnvironment(request, ctxEnvironment) {
    const fromRequest = (0, pricing_core_1.text)(request.data?.environment);
    if (fromRequest === 'live' || fromRequest === 'sandbox')
        return fromRequest;
    if ((0, pricing_core_1.text)(request.data?.testRunId))
        return 'sandbox';
    return ctxEnvironment === 'live' ? 'live' : 'sandbox';
}
function boundedLimit(value) {
    const n = Number(value ?? 25);
    if (!Number.isFinite(n) || n < 1)
        return 25;
    return Math.min(MAX_QUERY, Math.floor(n));
}
async function loadJob(jobId) {
    const snap = await db().collection('jobs').doc(jobId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    return { id: jobId, ...snap.data() };
}
async function loadPayment(paymentId) {
    if (!paymentId)
        return null;
    const snap = await db().collection('payments').doc(paymentId).get();
    return snap.exists ? { id: paymentId, ...snap.data() } : null;
}
async function writePricingAudit(entry) {
    const ref = db().collection('pricing_audit_events').doc();
    await ref.set({
        ...entry,
        eventId: ref.id,
        serverTimestamp: firestore_1.FieldValue.serverTimestamp(),
    });
    return ref.id;
}
async function hasOpenDisputeForJob(jobId) {
    const snap = await db().collection('dispute_cases')
        .where('jobId', '==', jobId)
        .limit(10)
        .get();
    return snap.docs.some((d) => !['resolved', 'closed'].includes((0, pricing_core_1.text)(d.data()?.status)));
}
async function loadObservationsForSegment(params) {
    let query = db().collection('price_observations')
        .where('category', '==', params.category)
        .where('status', '==', 'active')
        .limit(params.limit ?? 100);
    if (params.environment === 'sandbox' && params.testRunId) {
        query = query.where('testRunId', '==', params.testRunId);
    }
    const snap = await query.get();
    const normCity = (0, pricing_core_1.text)(params.city).toLocaleLowerCase('tr-TR');
    const normDistrict = (0, pricing_core_1.text)(params.district).toLocaleLowerCase('tr-TR');
    const normSub = (0, pricing_core_1.text)(params.subcategory || 'genel').toLocaleLowerCase('tr-TR');
    return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((row) => {
        if (params.environment === 'live' && row.isTestData === true)
            return false;
        const city = (0, pricing_core_1.text)(row.city).toLocaleLowerCase('tr-TR');
        if (params.tier === 'national')
            return true;
        if (city !== normCity)
            return false;
        if (params.tier === 'district_detailed') {
            return (0, pricing_core_1.text)(row.district).toLocaleLowerCase('tr-TR') === normDistrict
                && (0, pricing_core_1.text)(row.subcategory || 'genel').toLocaleLowerCase('tr-TR') === normSub;
        }
        if (params.tier === 'city_detailed') {
            return (0, pricing_core_1.text)(row.subcategory || 'genel').toLocaleLowerCase('tr-TR') === normSub;
        }
        return true;
    })
        .map((row) => ({
        jobId: (0, pricing_core_1.text)(row.sourceJobId),
        customerTotalMinor: Number(row.customerTotalMinor ?? 0),
        providerNetMinor: Number(row.providerNetMinor ?? 0) || undefined,
        category: (0, pricing_core_1.text)(row.category),
        subcategory: (0, pricing_core_1.text)(row.subcategory) || undefined,
        city: (0, pricing_core_1.text)(row.city),
        district: (0, pricing_core_1.text)(row.district) || undefined,
        completedAt: row.completedAt instanceof firestore_1.Timestamp ? row.completedAt.toDate() : undefined,
        isCorrection: row.isCorrection === true,
        isGoodwill: row.isGoodwill === true,
        isEmergency: row.isEmergency === true,
        isBundled: row.isBundled === true,
        weight: Number(row.weight ?? 1),
    }));
}
async function pickBestSegment(params) {
    const tiers = [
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
async function recordVerifiedPriceObservationHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'pricing.manage');
    const jobId = (0, pricing_core_1.text)(request.data?.jobId);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'İş kimliği gerekli.');
    const job = await loadJob(jobId);
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = (0, pricing_core_1.text)(request.data?.testRunId) || ctx.testRunId || (0, pricing_core_1.text)(job.testRunId);
    (0, admin_control_center_1.assertEnvironmentIsolation)(job, environment, testRunId);
    const payment = await loadPayment((0, pricing_core_1.text)(job.paymentIntentId));
    const openDispute = await hasOpenDisputeForJob(jobId);
    const customerTotalMinor = Number(request.data?.customerTotalMinor ?? payment?.customerTotalMinor ?? job.customerTotalMinor ?? 0);
    const eligibility = (0, pricing_core_1.canRecordObservation)({
        job,
        payment,
        hasOpenDispute: openDispute,
        hasSeriousQualityDispute: request.data?.hasSeriousQualityDispute === true,
        hasFraudAlert: request.data?.hasFraudAlert === true,
        category: (0, pricing_core_1.text)(job.category),
        city: (0, pricing_core_1.text)(job.city ?? job.serviceCity),
        customerTotalMinor,
    });
    if (!eligibility.ok) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş fiyat gözlemi için uygun değil.');
    }
    const dedupeKey = (0, pricing_core_1.observationDedupeKey)(jobId);
    const dup = await db().collection('price_observations').where('dedupeKey', '==', dedupeKey).limit(1).get();
    if (!dup.empty) {
        return { ok: true, idempotent: true, observationId: dup.docs[0].id };
    }
    const corr = correlationId();
    const ref = db().collection('price_observations').doc();
    const obsInput = {
        jobId,
        customerTotalMinor,
        providerNetMinor: Number(payment?.providerPayoutAmount ?? job.providerAmount ?? 0) * 100 || undefined,
        category: (0, pricing_core_1.text)(job.category),
        subcategory: (0, pricing_core_1.text)(job.subcategory) || undefined,
        city: (0, pricing_core_1.text)(job.city ?? job.serviceCity),
        district: (0, pricing_core_1.text)(job.district ?? job.serviceDistrict) || undefined,
        completedAt: job.completedAt instanceof firestore_1.Timestamp ? job.completedAt.toDate() : new Date(),
        isCorrection: job.isCorrectionJob === true,
        isEmergency: job.isEmergency === true,
    };
    await ref.set({
        observationId: ref.id,
        dedupeKey,
        sourceJobId: jobId,
        sourcePaymentId: (0, pricing_core_1.text)(job.paymentIntentId) || null,
        customerTotalMinor,
        providerNetMinor: obsInput.providerNetMinor ?? null,
        category: obsInput.category,
        subcategory: obsInput.subcategory ?? null,
        city: obsInput.city,
        district: obsInput.district ?? null,
        scopeAttributes: request.data?.scopeAttributes ?? null,
        weight: (0, pricing_core_1.observationWeight)(obsInput),
        status: 'active',
        modelVersion: pricing_core_1.PRICE_MODEL_VERSION,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: (0, pricing_core_1.text)(testRunId) || null,
        correlationId: corr,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    await writePricingAudit({
        action: 'price_observation_recorded',
        observationId: ref.id,
        jobId,
        actorId: ctx.staffId,
        correlationId: corr,
        environment,
        testRunId: (0, pricing_core_1.text)(testRunId) || null,
    });
    return { ok: true, observationId: ref.id, correlationId: corr };
}
async function calculatePriceEstimateHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'pricing.read');
    return buildEstimateResponse(request, ctx);
}
async function buildEstimateResponse(request, ctx) {
    const category = (0, pricing_core_1.text)(request.data?.category);
    const city = (0, pricing_core_1.text)(request.data?.city);
    if (!category || !city)
        throw new https_1.HttpsError('invalid-argument', 'Kategori ve şehir gerekli.');
    // Apps up to 1.0.15 label every customer request 'sandbox'; only a test run is one.
    const environment = ctx || (0, pricing_core_1.text)(request.data?.testRunId) ? requestEnvironment(request, ctx?.environment) : 'live';
    const testRunId = (0, pricing_core_1.text)(request.data?.testRunId) || ctx?.testRunId;
    const subcategory = (0, pricing_core_1.text)(request.data?.subcategory) || undefined;
    const district = (0, pricing_core_1.text)(request.data?.district) || undefined;
    const isLargeUncertain = request.data?.isLargeUncertain === true;
    const picked = await pickBestSegment({ category, subcategory, city, district, environment, testRunId });
    let adminProvisional = null;
    const segId = (0, pricing_core_1.segmentKey)({ category, subcategory, city, district, tier: picked.tier });
    const segSnap = await db().collection('price_market_segments').doc(segId).get();
    if (segSnap.exists) {
        const seg = segSnap.data();
        const minMinor = Number(seg.provisionalMinMinor ?? 0);
        const maxMinor = Number(seg.provisionalMaxMinor ?? 0);
        if (minMinor > 0 && maxMinor > minMinor)
            adminProvisional = { minMinor, maxMinor };
    }
    const estimate = (0, pricing_core_1.computeRobustEstimate)({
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
        testRunId: (0, pricing_core_1.text)(testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return { estimate, estimateId: estimateRef.id, segmentTier: picked.tier };
}
async function getCustomerPriceEstimateHandler(request) {
    const uid = (0, pricing_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const result = await buildEstimateResponse(request);
    const est = result.estimate;
    return (0, pricing_core_1.sanitizeCustomerPriceProjection)({
        estimatedMinMinor: est.estimatedMinMinor,
        estimatedMaxMinor: est.estimatedMaxMinor,
        estimatedRangeText: (0, pricing_core_1.formatTryRange)(est.estimatedMinMinor, est.estimatedMaxMinor),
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
async function getProviderPriceGuidanceHandler(request) {
    const uid = (0, pricing_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const result = await buildEstimateResponse(request);
    const offerMinor = Number(request.data?.offerAmountMinor ?? 0);
    const classification = offerMinor > 0
        ? (0, pricing_core_1.classifyOffer)(offerMinor, result.estimate)
        : 'insufficient_data';
    return (0, pricing_core_1.sanitizeProviderPriceProjection)({
        estimatedRangeText: (0, pricing_core_1.formatTryRange)(result.estimate.estimatedMinMinor, result.estimate.estimatedMaxMinor),
        confidenceLevel: result.estimate.confidenceLevel,
        offerClassification: classification,
        requiresExplanation: classification === 'above_expected_range' || classification === 'below_expected_range',
        requiresDiscovery: request.data?.isLargeUncertain === true,
        scopeBasis: result.estimate.scopeBasis,
        geographicBasis: result.estimate.geographicBasis,
    });
}
async function getAdminPriceSegmentsHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'pricing.read');
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = (0, pricing_core_1.text)(request.data?.testRunId) || ctx.testRunId;
    let query = db().collection('price_market_segments').limit(boundedLimit(request.data?.limit));
    if (environment === 'sandbox' && testRunId) {
        query = query.where('testRunId', '==', testRunId);
    }
    const snap = await query.get();
    return {
        segments: snap.docs.map((d) => {
            const row = d.data();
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
async function getAdminPriceSegmentDetailHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'pricing.read');
    const segmentId = (0, pricing_core_1.text)(request.data?.segmentId);
    if (!segmentId)
        throw new https_1.HttpsError('invalid-argument', 'Segment gerekli.');
    const snap = await db().collection('price_market_segments').doc(segmentId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Segment bulunamadı.');
    const row = snap.data();
    return {
        segment: row,
        recommendedAction: Number(row.sampleCount ?? 0) < 8 ? 'collect_more_data' : 'review_estimate',
    };
}
async function reviewPriceOutlierHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'pricing.outliers.review');
    const observationId = (0, pricing_core_1.text)(request.data?.observationId);
    const action = (0, pricing_core_1.text)(request.data?.action);
    const reason = (0, pricing_core_1.text)(request.data?.reason);
    if (!observationId || !action || !reason) {
        throw new https_1.HttpsError('invalid-argument', 'Gözlem, işlem ve neden gerekli.');
    }
    const ref = db().collection('price_observations').doc(observationId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Gözlem bulunamadı.');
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
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        immutable: true,
    });
    if (action === 'exclude') {
        await ref.set({ status: 'excluded', excludedReason: reason, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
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
async function getFixedPriceCandidatesHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'pricing.fixed_packages.manage');
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = (0, pricing_core_1.text)(request.data?.testRunId) || ctx.testRunId;
    let query = db().collection('fixed_price_candidates').limit(boundedLimit(request.data?.limit));
    if (environment === 'sandbox' && testRunId)
        query = query.where('testRunId', '==', testRunId);
    const snap = await query.get();
    return { candidates: snap.docs.map((d) => ({ candidateId: d.id, ...d.data() })) };
}
async function approveFixedPricePilotHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'pricing.fixed_packages.manage');
    if ((0, pricing_core_1.canAutoActivateFixedPrice)()) {
        throw new https_1.HttpsError('failed-precondition', 'Otomatik aktivasyon yasak.');
    }
    const candidateId = (0, pricing_core_1.text)(request.data?.candidateId);
    const reason = (0, pricing_core_1.text)(request.data?.reason);
    const customerPriceMinor = Number(request.data?.customerPriceMinor ?? 0);
    const providerNetMinor = Number(request.data?.providerNetMinor ?? 0);
    if (!candidateId || !reason || customerPriceMinor <= 0 || providerNetMinor <= 0) {
        throw new https_1.HttpsError('invalid-argument', 'Aday, neden ve fiyatlar gerekli.');
    }
    const candRef = db().collection('fixed_price_candidates').doc(candidateId);
    const candSnap = await candRef.get();
    if (!candSnap.exists)
        throw new https_1.HttpsError('not-found', 'Aday bulunamadı.');
    const cand = candSnap.data();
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
        environment: (0, pricing_core_1.text)(cand.environment) === 'live' ? 'live' : 'sandbox',
        isTestData: cand.isTestData === true,
        testRunId: (0, pricing_core_1.text)(cand.testRunId) || null,
        correlationId: corr,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        immutable: true,
    });
    await candRef.set({ status: 'approved_for_pilot', packageId: pkgRef.id, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
    await writePricingAudit({ action: 'fixed_price_pilot_approved', candidateId, packageId: pkgRef.id, actorId: ctx.staffId, reason, correlationId: corr });
    return { ok: true, packageId: pkgRef.id, correlationId: corr };
}
async function pauseFixedPricePackageHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'pricing.fixed_packages.manage');
    const packageId = (0, pricing_core_1.text)(request.data?.packageId);
    const reason = (0, pricing_core_1.text)(request.data?.reason);
    if (!packageId || !reason)
        throw new https_1.HttpsError('invalid-argument', 'Paket ve neden gerekli.');
    const corr = correlationId();
    await db().collection('fixed_price_packages').doc(packageId).set({
        status: 'paused',
        pausedAt: firestore_1.FieldValue.serverTimestamp(),
        pausedBy: ctx.staffId,
        pauseReason: reason,
        correlationId: corr,
    }, { merge: true });
    await writePricingAudit({ action: 'fixed_price_package_paused', packageId, actorId: ctx.staffId, reason, correlationId: corr });
    return { ok: true, correlationId: corr };
}
async function createCampaignHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'campaigns.manage');
    const name = (0, pricing_core_1.text)(request.data?.name);
    const campaignType = (0, pricing_core_1.text)(request.data?.campaignType);
    if (!name || !campaignType)
        throw new https_1.HttpsError('invalid-argument', 'Kampanya bilgileri eksik.');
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
        testRunId: ctx.testRunId || (0, pricing_core_1.text)(request.data?.testRunId) || null,
        createdBy: ctx.staffId,
        correlationId: corr,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return { ok: true, campaignId: ref.id, correlationId: corr };
}
async function updateCampaignHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'campaigns.manage');
    const campaignId = (0, pricing_core_1.text)(request.data?.campaignId);
    const reason = (0, pricing_core_1.text)(request.data?.reason);
    if (!campaignId || !reason)
        throw new https_1.HttpsError('invalid-argument', 'Kampanya ve neden gerekli.');
    const ref = db().collection('campaign_definitions').doc(campaignId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Kampanya bulunamadı.');
    const before = snap.data();
    const patch = { updatedAt: firestore_1.FieldValue.serverTimestamp(), updateReason: reason };
    for (const key of ['budgetMinor', 'maximumDiscountMinor', 'usageLimit', 'endAt', 'stopLossLimitMinor']) {
        if (request.data?.[key] != null)
            patch[key] = request.data[key];
    }
    const corr = correlationId();
    await ref.set(patch, { merge: true });
    await writePricingAudit({ action: 'campaign_updated', campaignId, before, after: patch, actorId: ctx.staffId, reason, correlationId: corr });
    return { ok: true, correlationId: corr };
}
async function approveCampaignHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'campaigns.approve');
    const campaignId = (0, pricing_core_1.text)(request.data?.campaignId);
    const reason = (0, pricing_core_1.text)(request.data?.reason);
    if (!campaignId || !reason)
        throw new https_1.HttpsError('invalid-argument', 'Kampanya ve neden gerekli.');
    const corr = correlationId();
    await db().collection('campaign_definitions').doc(campaignId).set({
        approvalStatus: 'approved',
        status: 'active',
        approvedBy: ctx.staffId,
        approvalReason: reason,
        approvedAt: firestore_1.FieldValue.serverTimestamp(),
        correlationId: corr,
    }, { merge: true });
    await writePricingAudit({ action: 'campaign_approved', campaignId, actorId: ctx.staffId, reason, correlationId: corr });
    return { ok: true, correlationId: corr };
}
async function validateCampaignEligibilityHandler(request) {
    const uid = (0, pricing_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const campaignId = (0, pricing_core_1.text)(request.data?.campaignId);
    if (!campaignId)
        throw new https_1.HttpsError('invalid-argument', 'Kampanya gerekli.');
    const snap = await db().collection('campaign_definitions').doc(campaignId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Kampanya bulunamadı.');
    const campaign = snap.data();
    const environment = requestEnvironment(request);
    const testRunId = (0, pricing_core_1.text)(request.data?.testRunId);
    (0, admin_control_center_1.assertEnvironmentIsolation)(campaign, environment, testRunId);
    const redemptions = await db().collection('campaign_redemptions')
        .where('campaignId', '==', campaignId)
        .where('customerId', '==', uid)
        .get();
    const result = (0, pricing_core_1.validateCampaignEligibilityCore)(campaign, {
        customerId: uid,
        category: (0, pricing_core_1.text)(request.data?.category),
        city: (0, pricing_core_1.text)(request.data?.city),
        district: (0, pricing_core_1.text)(request.data?.district) || undefined,
        orderMinor: Number(request.data?.orderMinor ?? 0),
        customerRedemptions: redemptions.size,
        priorRedemptions: Number(campaign.redemptionCount ?? 0),
        budgetRemainingMinor: Number(campaign.budgetMinor ?? 0) - Number(campaign.spentMinor ?? 0),
        stopLossBreached: campaign.stopLossBreached === true,
    });
    return result;
}
async function applyCampaignRedemptionHandler(request) {
    const uid = (0, pricing_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const campaignId = (0, pricing_core_1.text)(request.data?.campaignId);
    const jobId = (0, pricing_core_1.text)(request.data?.jobId);
    const idempotencyKey = (0, pricing_core_1.text)(request.data?.idempotencyKey) || `${campaignId}:${uid}:${jobId}`;
    if (!campaignId || !jobId)
        throw new https_1.HttpsError('invalid-argument', 'Kampanya ve iş gerekli.');
    const existing = await db().collection('campaign_redemptions').where('idempotencyKey', '==', idempotencyKey).limit(1).get();
    if (!existing.empty)
        return { ok: true, idempotent: true, redemptionId: existing.docs[0].id };
    const eligibility = await validateCampaignEligibilityHandler({
        ...request,
        data: { ...request.data, campaignId },
    });
    if (!eligibility.ok)
        throw new https_1.HttpsError('failed-precondition', eligibility.reason || 'Kampanya uygulanamaz.');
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
        testRunId: (0, pricing_core_1.text)(request.data?.testRunId) || null,
        correlationId: corr,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    await db().collection('campaign_definitions').doc(campaignId).set({
        spentMinor: firestore_1.FieldValue.increment(discountMinor),
        redemptionCount: firestore_1.FieldValue.increment(1),
    }, { merge: true });
    return { ok: true, redemptionId: ref.id, discountMinor, correlationId: corr };
}
async function createReferralCodeHandler(request) {
    const uid = (0, pricing_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const code = (0, pricing_core_1.text)(request.data?.code) || `CZ${uid.slice(0, 6).toUpperCase()}`;
    const environment = requestEnvironment(request);
    const testRunId = (0, pricing_core_1.text)(request.data?.testRunId);
    const existing = await db().collection('referral_records')
        .where('referrerId', '==', uid)
        .where('code', '==', code)
        .limit(1)
        .get();
    if (!existing.empty)
        return { ok: true, code, referralId: existing.docs[0].id };
    const ref = db().collection('referral_records').doc();
    await ref.set({
        referralId: ref.id,
        referrerId: uid,
        code,
        status: 'active',
        rewardStatus: 'pending',
        environment,
        isTestData: environment === 'sandbox',
        testRunId: (0, pricing_core_1.text)(testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return { ok: true, code, referralId: ref.id };
}
async function validateReferralCodeHandler(request) {
    const uid = (0, pricing_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const code = (0, pricing_core_1.text)(request.data?.code);
    if (!code)
        throw new https_1.HttpsError('invalid-argument', 'Kod gerekli.');
    const snap = await db().collection('referral_records').where('code', '==', code).limit(1).get();
    if (snap.empty)
        throw new https_1.HttpsError('not-found', 'Kod bulunamadı.');
    const row = snap.docs[0].data();
    const check = (0, pricing_core_1.validateReferralCore)({
        referrerId: (0, pricing_core_1.text)(row.referrerId),
        referredId: uid,
        relationshipExists: false,
    });
    if (!check.ok)
        throw new https_1.HttpsError('failed-precondition', check.reason || 'Kod geçersiz.');
    return { ok: true, referrerId: (0, pricing_core_1.text)(row.referrerId) };
}
async function finalizeReferralRewardHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'campaigns.manage');
    const referralId = (0, pricing_core_1.text)(request.data?.referralId);
    const jobId = (0, pricing_core_1.text)(request.data?.jobId);
    const reason = (0, pricing_core_1.text)(request.data?.reason);
    if (!referralId || !jobId || !reason)
        throw new https_1.HttpsError('invalid-argument', 'Referans bilgileri eksik.');
    const ref = db().collection('referral_records').doc(referralId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Referans bulunamadı.');
    const row = snap.data();
    const rewardKey = `referral_reward:${referralId}:${jobId}`;
    const dup = await db().collection('campaign_redemptions').where('idempotencyKey', '==', rewardKey).limit(1).get();
    if (!dup.empty)
        return { ok: true, idempotent: true };
    if ((0, pricing_core_1.text)(row.rewardStatus) === 'issued' && (0, pricing_core_1.text)(row.qualifyingJobId) === jobId) {
        return { ok: true, idempotent: true };
    }
    const job = await loadJob(jobId);
    const check = (0, pricing_core_1.validateReferralCore)({
        referrerId: (0, pricing_core_1.text)(row.referrerId),
        referredId: (0, pricing_core_1.text)(row.referredId ?? job.customerId),
        relationshipExists: true,
        jobCompleted: isJobValidlyClosed(job),
        rewardIssued: (0, pricing_core_1.text)(row.rewardStatus) === 'issued',
    });
    if (!check.ok)
        throw new https_1.HttpsError('failed-precondition', check.reason || 'Ödül verilemez.');
    const corr = correlationId();
    await ref.set({
        rewardStatus: 'issued',
        qualifyingJobId: jobId,
        rewardIssuedAt: firestore_1.FieldValue.serverTimestamp(),
        correlationId: corr,
    }, { merge: true });
    await writePricingAudit({ action: 'referral_reward_finalized', referralId, jobId, actorId: ctx.staffId, reason, correlationId: corr });
    return { ok: true, correlationId: corr };
}
function isJobValidlyClosed(job) {
    return job.completedAt != null || (0, pricing_core_1.text)(job.status) === 'completed';
}
async function getAdminGrowthOverviewHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'growth.analytics.read');
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = (0, pricing_core_1.text)(request.data?.testRunId) || ctx.testRunId;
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
            activeCampaigns: campaigns.docs.filter((d) => (0, pricing_core_1.text)(d.data().status) === 'active').length,
            referralRecords: referrals.size,
            issuedReferralRewards: referrals.docs.filter((d) => (0, pricing_core_1.text)(d.data().rewardStatus) === 'issued').length,
        },
        environment,
        testRunId: testRunId || null,
    };
}
exports.recordVerifiedPriceObservation = (0, https_1.onCall)(recordVerifiedPriceObservationHandler);
exports.calculatePriceEstimate = (0, https_1.onCall)(calculatePriceEstimateHandler);
exports.getCustomerPriceEstimate = (0, https_1.onCall)(getCustomerPriceEstimateHandler);
exports.getProviderPriceGuidance = (0, https_1.onCall)(getProviderPriceGuidanceHandler);
exports.getAdminPriceSegments = (0, https_1.onCall)(getAdminPriceSegmentsHandler);
exports.getAdminPriceSegmentDetail = (0, https_1.onCall)(getAdminPriceSegmentDetailHandler);
exports.reviewPriceOutlier = (0, https_1.onCall)(reviewPriceOutlierHandler);
exports.getFixedPriceCandidates = (0, https_1.onCall)(getFixedPriceCandidatesHandler);
exports.approveFixedPricePilot = (0, https_1.onCall)(approveFixedPricePilotHandler);
exports.pauseFixedPricePackage = (0, https_1.onCall)(pauseFixedPricePackageHandler);
exports.createCampaign = (0, https_1.onCall)(createCampaignHandler);
exports.updateCampaign = (0, https_1.onCall)(updateCampaignHandler);
exports.approveCampaign = (0, https_1.onCall)(approveCampaignHandler);
exports.validateCampaignEligibility = (0, https_1.onCall)(validateCampaignEligibilityHandler);
exports.applyCampaignRedemption = (0, https_1.onCall)(applyCampaignRedemptionHandler);
exports.createReferralCode = (0, https_1.onCall)(createReferralCodeHandler);
exports.validateReferralCode = (0, https_1.onCall)(validateReferralCodeHandler);
exports.finalizeReferralReward = (0, https_1.onCall)(finalizeReferralRewardHandler);
exports.getAdminGrowthOverview = (0, https_1.onCall)(getAdminGrowthOverviewHandler);
