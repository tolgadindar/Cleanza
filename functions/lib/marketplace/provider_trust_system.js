"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCustomerProviderTrustBadges = exports.applyProviderQualityAction = exports.getAdminProviderQualityDetail = exports.getAdminProviderQualityQueue = exports.recordProviderTrustEvent = exports.recalculateProviderTrust = exports.getProviderTrustProfile = void 0;
exports.recordProviderTrustEventInternal = recordProviderTrustEventInternal;
exports.recalculateProviderTrustInternal = recalculateProviderTrustInternal;
exports.getProviderTrustProfileHandler = getProviderTrustProfileHandler;
exports.recalculateProviderTrustHandler = recalculateProviderTrustHandler;
exports.recordProviderTrustEventHandler = recordProviderTrustEventHandler;
exports.getAdminProviderQualityQueueHandler = getAdminProviderQualityQueueHandler;
exports.getAdminProviderQualityDetailHandler = getAdminProviderQualityDetailHandler;
exports.applyProviderQualityActionHandler = applyProviderQualityActionHandler;
exports.getCustomerProviderTrustBadgesHandler = getCustomerProviderTrustBadgesHandler;
/**
 * Phase 15 — provider trust profiles, events, quality control callables.
 */
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const admin_control_center_1 = require("../admin/admin_control_center");
const staff_permissions_1 = require("../admin/staff_permissions");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const provider_trust_core_1 = require("./provider_trust_core");
const provider_eligibility_1 = require("./provider_eligibility");
const db = () => (0, admin_sdk_1.adminFirestore)();
const MAX_QUERY = 50;
const PRIVATE_DENY = new Set([
    'iban', 'taxNumber', 'identityNumber', 'homeAddress', 'subMerchantKey',
    'fullAddress', 'addressLine', 'exactAddress',
]);
function text(value) {
    return String(value ?? '').trim();
}
function boundedLimit(value) {
    const n = Number(value ?? 25);
    if (!Number.isFinite(n) || n < 1)
        return 25;
    return Math.min(MAX_QUERY, Math.floor(n));
}
function correlationId() {
    return `tr_${(0, crypto_1.randomUUID)().replace(/-/g, '').slice(0, 16)}`;
}
function requestEnvironment(request, ctxEnvironment) {
    const fromRequest = text(request.data?.environment);
    if (fromRequest === 'live' || fromRequest === 'sandbox')
        return fromRequest;
    const testRunId = text(request.data?.testRunId);
    if (testRunId)
        return 'sandbox';
    return ctxEnvironment === 'live' ? 'live' : 'sandbox';
}
function toDate(value) {
    if (!value)
        return null;
    if (value instanceof Date)
        return value;
    if (value instanceof firestore_1.Timestamp)
        return value.toDate();
    const parsed = new Date(String(value));
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}
function sanitizeProjection(data) {
    const out = {};
    for (const [key, value] of Object.entries(data)) {
        if (PRIVATE_DENY.has(key))
            continue;
        if (value instanceof firestore_1.Timestamp) {
            out[key] = value.toDate().toISOString();
            continue;
        }
        if (value && typeof value === 'object' && '_methodName' in value) {
            continue;
        }
        out[key] = value;
    }
    return out;
}
function filterEventsByTestRun(events, testRunId) {
    if (!testRunId)
        return events;
    return events.filter((e) => text(e.testRunId) === testRunId);
}
async function loadProviderUser(providerId) {
    const snap = await db().collection('users').doc(providerId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Usta bulunamadı.');
    return { id: providerId, ...snap.data() };
}
async function writeTrustAudit(entry) {
    const ref = db().collection('provider_trust_audit_events').doc();
    await ref.set({
        ...entry,
        serverTimestamp: firestore_1.FieldValue.serverTimestamp(),
    });
    return ref.id;
}
async function recordProviderTrustEventInternal(params) {
    const eventKey = params.eventKey || (0, crypto_1.createHash)('sha256')
        .update(`${params.providerId}:${params.eventType}:${params.sourceId ?? ''}`)
        .digest('hex')
        .slice(0, 40);
    const existing = await db().collection('provider_trust_events')
        .where('eventKey', '==', eventKey)
        .limit(1)
        .get();
    if (!existing.empty)
        return { recorded: false };
    const ref = db().collection('provider_trust_events').doc();
    await ref.set({
        eventId: ref.id,
        providerId: params.providerId,
        eventType: params.eventType,
        eventKey,
        sourceId: text(params.sourceId) || null,
        metadata: params.metadata ?? {},
        environment: params.environment,
        isTestData: params.environment === 'sandbox',
        testRunId: text(params.testRunId) || null,
        actorId: text(params.actorId) || null,
        excludeFromScore: params.excludeFromScore === true,
        riskOverride: text(params.riskOverride) || null,
        occurredAt: params.occurredAt ?? firestore_1.FieldValue.serverTimestamp(),
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return { recorded: true, eventId: ref.id };
}
async function recalculateProviderTrustInternal(providerId, environment, testRunId, actorId) {
    const provider = await loadProviderUser(providerId);
    (0, admin_control_center_1.assertEnvironmentIsolation)(provider, environment, testRunId);
    const snap = await db().collection('provider_trust_events')
        .where('providerId', '==', providerId)
        .orderBy('occurredAt', 'desc')
        .limit(200)
        .get();
    const events = filterEventsByTestRun(snap.docs.map((d) => d.data()), testRunId);
    const calc = (0, provider_eligibility_1.rebuildTrustFromEvents)(events);
    const cleanRatio = calc.metrics.completedJobCount > 0
        ? calc.metrics.cleanCompletedJobCount / calc.metrics.completedJobCount
        : 0;
    const operationalLevel = (0, provider_trust_core_1.operationalLevelFromProfile)(calc.trustScore, cleanRatio, calc.metrics.completedJobCount, calc.metrics.academyCompletionRate);
    const profileRef = db().collection('provider_trust_profiles').doc(providerId);
    const existing = await profileRef.get();
    const restrictions = existing.exists
        ? existing.data().operationalRestrictions ?? {}
        : {};
    const payload = {
        providerId,
        trustScore: calc.trustScore,
        trustLevel: calc.trustLevel,
        riskLevel: calc.riskLevel,
        operationalLevel,
        ...calc.metrics,
        mandatoryTrainingStatus: text(existing.data()?.mandatoryTrainingStatus) || 'pending',
        documentComplianceStatus: provider.documentsValid === false ? 'invalid' : 'valid',
        factorGroups: calc.factorGroups,
        minimumSampleApplied: calc.minimumSampleApplied,
        operationalRestrictions: restrictions,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: text(testRunId) || null,
        lastCalculatedAt: firestore_1.FieldValue.serverTimestamp(),
        nextReviewAt: firestore_1.Timestamp.fromDate(new Date(Date.now() + 30 * 86400000)),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    };
    await profileRef.set(payload, { merge: true });
    await writeTrustAudit({
        action: 'trust_recalculated',
        providerId,
        actorId: actorId ?? null,
        environment,
        testRunId: text(testRunId) || null,
        correlationId: correlationId(),
        metadata: { trustScore: calc.trustScore, trustLevel: calc.trustLevel },
    });
    return sanitizeProjection(payload);
}
const QUALITY_QUEUE_VIEWS = {
    pending_review: (p) => text(p.reviewStatus) === 'pending' || !p.lastCalculatedAt,
    high_risk: (p) => text(p.riskLevel) === 'high' || text(p.riskLevel) === 'critical',
    high_correction: (p) => Number(p.correctionRate ?? 0) >= 0.2,
    open_complaints: (p) => Number(p.complaintRate ?? 0) > 0 && text(p.riskLevel) !== 'low',
    expiring_documents: (p) => text(p.documentComplianceStatus) === 'expiring',
    missing_training: (p) => ['incomplete', 'overdue', 'pending'].includes(text(p.mandatoryTrainingStatus)),
    probation: (p) => text(p.trustLevel) === 'probation' || text(p.trustLevel) === 'restricted',
    trusted: (p) => text(p.trustLevel) === 'trusted',
    elite_candidates: (p) => text(p.trustLevel) === 'trusted' && Number(p.trustScore ?? 0) >= 82,
};
async function getProviderTrustProfileHandler(request) {
    const uid = text(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const providerId = text(request.data?.providerId) || uid;
    const environment = requestEnvironment(request);
    const testRunId = text(request.data?.testRunId);
    const provider = await loadProviderUser(providerId);
    (0, admin_control_center_1.assertEnvironmentIsolation)(provider, environment, testRunId);
    if (providerId !== uid) {
        const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
        (0, staff_permissions_1.assertStaffPermission)(ctx, 'provider_quality.read');
    }
    const snap = await db().collection('provider_trust_profiles').doc(providerId).get();
    if (!snap.exists) {
        const created = await recalculateProviderTrustInternal(providerId, environment, testRunId, uid);
        return { profile: created };
    }
    return { profile: sanitizeProjection({ providerId, ...snap.data() }) };
}
async function recalculateProviderTrustHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'provider_quality.review');
    let providerId = text(request.data?.providerId);
    const email = text(request.data?.email).toLowerCase();
    if (!providerId && email) {
        const byEmail = await db().collection('users').where('email', '==', email).limit(1).get();
        if (byEmail.empty)
            throw new https_1.HttpsError('not-found', 'Bu e-postayla kullanıcı bulunamadı.');
        providerId = byEmail.docs[0].id;
    }
    if (!providerId)
        throw new https_1.HttpsError('invalid-argument', 'Usta kimliği gerekli.');
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = text(request.data?.testRunId) || ctx.testRunId;
    const profile = await recalculateProviderTrustInternal(providerId, environment, testRunId, ctx.staffId);
    return { ok: true, profile };
}
async function recordProviderTrustEventHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'provider_quality.review');
    const providerId = text(request.data?.providerId);
    const eventType = text(request.data?.eventType);
    const sourceId = text(request.data?.sourceId);
    if (!providerId || !eventType) {
        throw new https_1.HttpsError('invalid-argument', 'Usta ve olay türü gerekli.');
    }
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = text(request.data?.testRunId) || ctx.testRunId;
    const provider = await loadProviderUser(providerId);
    (0, admin_control_center_1.assertEnvironmentIsolation)(provider, environment, testRunId);
    const eventKey = text(request.data?.eventKey) || (0, crypto_1.createHash)('sha256')
        .update(`${providerId}:${eventType}:${sourceId}`)
        .digest('hex')
        .slice(0, 40);
    const result = await recordProviderTrustEventInternal({
        providerId,
        eventType,
        eventKey,
        sourceId,
        metadata: request.data?.metadata ?? {},
        environment,
        testRunId,
        actorId: ctx.staffId,
        excludeFromScore: request.data?.excludeFromScore === true,
        riskOverride: text(request.data?.riskOverride) || undefined,
        occurredAt: toDate(request.data?.occurredAt) ?? undefined,
    });
    if (result.recorded) {
        await recalculateProviderTrustInternal(providerId, environment, testRunId, ctx.staffId);
    }
    return { ok: true, ...result };
}
async function getAdminProviderQualityQueueHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'provider_quality.read');
    const view = text(request.data?.view) || 'pending_review';
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = text(request.data?.testRunId) || ctx.testRunId;
    const limit = boundedLimit(request.data?.limit);
    let query = db().collection('provider_trust_profiles').limit(limit);
    if (environment === 'sandbox' && testRunId) {
        query = query.where('testRunId', '==', testRunId);
    }
    const snap = await query.get();
    const predicate = QUALITY_QUEUE_VIEWS[view] ?? QUALITY_QUEUE_VIEWS.pending_review;
    const items = snap.docs
        .map((d) => sanitizeProjection({ providerId: d.id, ...d.data() }))
        .filter(predicate)
        .slice(0, limit);
    const viewLabels = {
        pending_review: 'İnceleme Bekleyenler',
        high_risk: 'Yüksek Riskli Ustalar',
        high_correction: 'Düzeltme Oranı Yüksek',
        open_complaints: 'Şikâyeti Açık Olanlar',
        expiring_documents: 'Belgesi Yakında Bitecekler',
        missing_training: 'Eğitimi Eksik Olanlar',
        probation: 'Deneme Sürecindeki Ustalar',
        trusted: 'Güvenilir Ustalar',
        elite_candidates: 'Elite Adayları',
    };
    return {
        view,
        viewLabel: viewLabels[view] ?? view,
        items,
        bounded: true,
        environment,
        testRunId: testRunId || null,
    };
}
async function getAdminProviderQualityDetailHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'provider_quality.read');
    const providerId = text(request.data?.providerId);
    if (!providerId)
        throw new https_1.HttpsError('invalid-argument', 'Usta kimliği gerekli.');
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = text(request.data?.testRunId) || ctx.testRunId;
    const provider = await loadProviderUser(providerId);
    (0, admin_control_center_1.assertEnvironmentIsolation)(provider, environment, testRunId);
    const profileSnap = await db().collection('provider_trust_profiles').doc(providerId).get();
    const profile = profileSnap.exists
        ? sanitizeProjection({ providerId, ...profileSnap.data() })
        : await recalculateProviderTrustInternal(providerId, environment, testRunId, ctx.staffId);
    const eventsSnap = await db().collection('provider_trust_events')
        .where('providerId', '==', providerId)
        .orderBy('occurredAt', 'desc')
        .limit(30)
        .get();
    const reviewsSnap = await db().collection('provider_quality_reviews')
        .where('providerId', '==', providerId)
        .limit(20)
        .get();
    const reviews = reviewsSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
        const aMs = toDate(a.createdAt)?.getTime() ?? 0;
        const bMs = toDate(b.createdAt)?.getTime() ?? 0;
        return bMs - aMs;
    });
    const certsSnap = await db().collection('provider_certifications')
        .where('providerId', '==', providerId)
        .limit(20)
        .get();
    return {
        provider: sanitizeProjection({
            id: providerId,
            displayName: provider.publicDisplayName ?? provider.displayName,
            primaryCategory: provider.primaryCategory,
            providerStatus: provider.providerStatus,
            documentsValid: provider.documentsValid,
        }),
        profile,
        events: filterEventsByTestRun(eventsSnap.docs.map((d) => ({ id: d.id, ...d.data() })), testRunId).map((row) => sanitizeProjection(row)),
        reviews: reviews.map((d) => sanitizeProjection(d)),
        certifications: certsSnap.docs.map((d) => sanitizeProjection({ id: d.id, ...d.data() })),
        customerBadges: (0, provider_trust_core_1.customerTrustBadges)({
            trustLevel: text(profile.trustLevel),
            trustScore: Number(profile.trustScore ?? 0),
            customerRatingAverage: Number(profile.customerRatingAverage ?? 0),
            customerRatingCount: Number(profile.customerRatingCount ?? 0),
            documentsValid: provider.documentsValid === true,
            identityVerified: provider.identityVerified === true,
            academyCompletionRate: Number(profile.academyCompletionRate ?? 0),
            completedJobCount: Number(profile.completedJobCount ?? 0),
            operationalLevel: text(profile.operationalLevel),
        }),
    };
}
const QUALITY_ACTIONS = {
    probation: {
        permission: 'provider_quality.restrict',
        apply: (r) => ({ ...r, trustLevelOverride: 'probation' }),
    },
    restrict_category: {
        permission: 'provider_quality.restrict',
        apply: (r, data) => {
            const category = text(data.category);
            const blocked = new Set(Array.isArray(r.blockedCategories) ? r.blockedCategories : []);
            if (category)
                blocked.add(category);
            return { ...r, blockedCategories: [...blocked] };
        },
    },
    restrict_emergency: {
        permission: 'provider_quality.restrict',
        apply: (r) => ({ ...r, restrictEmergency: true }),
    },
    restrict_high_value: {
        permission: 'provider_quality.restrict',
        apply: (r) => ({ ...r, restrictHighValue: true }),
    },
    require_retraining: {
        permission: 'provider_quality.restrict',
        apply: (r) => ({ ...r, requireRetraining: true }),
    },
    require_document_renewal: {
        permission: 'provider_quality.restrict',
        apply: (r) => ({ ...r, requireDocumentRenewal: true }),
    },
    suspend_job_acceptance: {
        permission: 'provider_quality.restrict',
        apply: (r) => ({ ...r, suspendJobAcceptance: true }),
    },
    restore_eligibility: {
        permission: 'provider_quality.promote',
        apply: () => ({}),
    },
    promote_trusted: {
        permission: 'provider_quality.promote',
        apply: (r) => ({ ...r, trustLevelOverride: 'trusted' }),
    },
    promote_elite: {
        permission: 'provider_quality.promote',
        apply: (r) => ({ ...r, trustLevelOverride: 'elite' }),
    },
    schedule_manual_review: {
        permission: 'provider_quality.review',
        apply: (r, data) => ({
            ...r,
            manualReviewScheduledAt: data.reviewAt ?? firestore_1.FieldValue.serverTimestamp(),
        }),
    },
};
async function applyProviderQualityActionHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    const providerId = text(request.data?.providerId);
    const action = text(request.data?.action);
    const reason = text(request.data?.reason);
    if (!providerId || !action || !reason) {
        throw new https_1.HttpsError('invalid-argument', 'Usta, işlem ve neden gerekli.');
    }
    const spec = QUALITY_ACTIONS[action];
    if (!spec)
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz kalite işlemi.');
    (0, staff_permissions_1.assertStaffPermission)(ctx, spec.permission);
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = text(request.data?.testRunId) || ctx.testRunId;
    const provider = await loadProviderUser(providerId);
    (0, admin_control_center_1.assertEnvironmentIsolation)(provider, environment, testRunId);
    const profileRef = db().collection('provider_trust_profiles').doc(providerId);
    const beforeSnap = await profileRef.get();
    const before = beforeSnap.exists ? beforeSnap.data() : {};
    const beforeRestrictions = before.operationalRestrictions ?? {};
    const afterRestrictions = spec.apply({ ...beforeRestrictions }, request.data);
    const corr = correlationId();
    const reviewRef = db().collection('provider_quality_reviews').doc();
    await reviewRef.set({
        reviewId: reviewRef.id,
        providerId,
        action,
        reason,
        beforeState: {
            trustLevel: before.trustLevel ?? null,
            riskLevel: before.riskLevel ?? null,
            operationalRestrictions: beforeRestrictions,
        },
        afterState: {
            operationalRestrictions: afterRestrictions,
            trustLevelOverride: afterRestrictions.trustLevelOverride ?? null,
        },
        actorStaffId: ctx.staffId,
        actorRole: ctx.roleTemplate,
        correlationId: corr,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: text(testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    const updates = {
        operationalRestrictions: afterRestrictions,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    };
    if (action === 'require_retraining')
        updates.mandatoryTrainingStatus = 'incomplete';
    if (action === 'restore_eligibility') {
        updates.mandatoryTrainingStatus = 'complete';
        updates.operationalRestrictions = {};
    }
    const override = text(afterRestrictions.trustLevelOverride);
    if (override)
        updates.trustLevel = override;
    await profileRef.set(updates, { merge: true });
    await writeTrustAudit({
        action: 'quality_action_applied',
        providerId,
        actorId: ctx.staffId,
        actorRole: ctx.roleTemplate,
        reason,
        correlationId: corr,
        environment,
        testRunId: text(testRunId) || null,
        metadata: { qualityAction: action },
    });
    await (0, staff_permissions_1.writeStaffAudit)({
        action: 'provider_quality_action',
        actorId: ctx.staffId,
        actorRole: ctx.roleTemplate,
        targetType: 'provider',
        targetId: providerId,
        reason,
        correlationId: corr,
        metadata: { qualityAction: action },
    });
    return { ok: true, reviewId: reviewRef.id, correlationId: corr };
}
async function getCustomerProviderTrustBadgesHandler(request) {
    const uid = text(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const providerId = text(request.data?.providerId);
    if (!providerId)
        throw new https_1.HttpsError('invalid-argument', 'Usta kimliği gerekli.');
    const provider = await loadProviderUser(providerId);
    const snap = await db().collection('provider_trust_profiles').doc(providerId).get();
    const profile = snap.exists ? snap.data() : {};
    const badges = (0, provider_trust_core_1.customerTrustBadges)({
        trustLevel: text(profile.trustLevel),
        customerRatingAverage: Number(profile.customerRatingAverage ?? 0),
        customerRatingCount: Number(profile.customerRatingCount ?? 0),
        documentsValid: provider.documentsValid === true,
        identityVerified: provider.identityVerified === true,
        academyCompletionRate: Number(profile.academyCompletionRate ?? 0),
        completedJobCount: Number(profile.completedJobCount ?? 0),
        operationalLevel: text(profile.operationalLevel),
    });
    return { badges, bounded: true };
}
exports.getProviderTrustProfile = (0, https_1.onCall)(getProviderTrustProfileHandler);
exports.recalculateProviderTrust = (0, https_1.onCall)(recalculateProviderTrustHandler);
exports.recordProviderTrustEvent = (0, https_1.onCall)(recordProviderTrustEventHandler);
exports.getAdminProviderQualityQueue = (0, https_1.onCall)(getAdminProviderQualityQueueHandler);
exports.getAdminProviderQualityDetail = (0, https_1.onCall)(getAdminProviderQualityDetailHandler);
exports.applyProviderQualityAction = (0, https_1.onCall)(applyProviderQualityActionHandler);
exports.getCustomerProviderTrustBadges = (0, https_1.onCall)(getCustomerProviderTrustBadgesHandler);
