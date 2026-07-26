"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadTrustProfile = loadTrustProfile;
exports.loadActiveCertifications = loadActiveCertifications;
exports.evaluateTrustRestrictions = evaluateTrustRestrictions;
exports.evaluateMandatoryTraining = evaluateMandatoryTraining;
exports.validateProviderOperationalEligibility = validateProviderOperationalEligibility;
exports.assertProviderOperationalEligibility = assertProviderOperationalEligibility;
exports.rebuildTrustFromEvents = rebuildTrustFromEvents;
/**
 * Phase 15 — shared authoritative provider operational eligibility.
 */
const https_1 = require("firebase-functions/v2/https");
const admin_control_center_1 = require("../admin/admin_control_center");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const provider_trust_core_1 = require("./provider_trust_core");
const db = () => (0, admin_sdk_1.adminFirestore)();
function text(value) {
    return String(value ?? '').trim();
}
async function loadTrustProfile(providerId) {
    const snap = await db().collection('provider_trust_profiles').doc(providerId).get();
    return snap.exists ? { providerId, ...snap.data() } : null;
}
async function loadActiveCertifications(providerId, testRunId) {
    let query = db().collection('provider_certifications')
        .where('providerId', '==', providerId)
        .where('status', '==', 'active');
    if (testRunId)
        query = query.where('testRunId', '==', testRunId);
    const snap = await query.limit(50).get();
    const now = Date.now();
    return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((row) => {
        const expiresAt = row.expiresAt;
        if (!expiresAt)
            return true;
        const ms = expiresAt instanceof Date ? expiresAt.getTime() : new Date(String(expiresAt)).getTime();
        return !Number.isFinite(ms) || ms > now;
    });
}
function evaluateTrustRestrictions(profile, ctx) {
    if (!profile)
        return { ok: true };
    const restrictions = profile.operationalRestrictions ?? {};
    if (restrictions.suspendJobAcceptance === true) {
        return { ok: false, reason: 'Usta geçici olarak iş kabul edemiyor.', code: 'job_acceptance_suspended' };
    }
    if (ctx.isEmergency === true && restrictions.restrictEmergency === true) {
        return { ok: false, reason: 'Usta acil işler için kısıtlandı.', code: 'emergency_restricted' };
    }
    if (ctx.isHighValue === true && restrictions.restrictHighValue === true) {
        return { ok: false, reason: 'Usta yüksek değerli işler için kısıtlandı.', code: 'high_value_restricted' };
    }
    const blocked = Array.isArray(restrictions.blockedCategories)
        ? restrictions.blockedCategories
        : [];
    const norm = (v) => v.toLocaleLowerCase('tr-TR');
    if (blocked.some((c) => norm(c) === norm(ctx.category))) {
        return { ok: false, reason: 'Usta bu kategori için kısıtlandı.', code: 'category_restricted' };
    }
    const trustLevel = text(profile.trustLevel);
    const riskLevel = text(profile.riskLevel);
    if (riskLevel === 'critical') {
        return { ok: false, reason: 'Usta güvenlik incelemesi nedeniyle uygun değil.', code: 'critical_risk' };
    }
    if (trustLevel === 'restricted') {
        return { ok: false, reason: 'Usta güven endeksi bu iş için uygun değil.', code: 'trust_restricted' };
    }
    if (ctx.isEmergency === true && ['restricted', 'probation'].includes(trustLevel)) {
        return { ok: false, reason: 'Acil iş için güven seviyesi yetersiz.', code: 'emergency_trust_insufficient' };
    }
    const minTrust = Number(restrictions.minTrustScoreForCategory ?? 0);
    if (minTrust > 0 && Number(profile.trustScore ?? 0) < minTrust) {
        return { ok: false, reason: 'Kategori için güven puanı yetersiz.', code: 'category_trust_threshold' };
    }
    return { ok: true };
}
function evaluateMandatoryTraining(certifications, mandatoryCourseIds, category) {
    if (!mandatoryCourseIds.length)
        return { ok: true };
    const norm = (v) => v.toLocaleLowerCase('tr-TR');
    const activeCourseIds = new Set(certifications.map((c) => text(c.courseId)));
    const activeCategories = new Set(certifications.flatMap((c) => {
        const comp = text(c.competency ?? c.category);
        return comp ? [norm(comp)] : [];
    }));
    for (const courseId of mandatoryCourseIds) {
        if (!activeCourseIds.has(courseId)) {
            return {
                ok: false,
                reason: 'Zorunlu eğitim tamamlanmamış.',
                code: 'mandatory_training_missing',
            };
        }
    }
    const categoryCerts = certifications.filter((c) => {
        const comp = text(c.competency ?? c.category);
        return comp && norm(comp) === norm(category);
    });
    if (categoryCerts.length === 0 && mandatoryCourseIds.some((id) => id.includes('category'))) {
        return {
            ok: false,
            reason: 'Kategori yetkinliği sertifikası bulunmuyor.',
            code: 'category_competency_missing',
        };
    }
    return { ok: true };
}
async function validateProviderOperationalEligibility(provider, ctx) {
    (0, admin_control_center_1.assertEnvironmentIsolation)(provider, ctx.environment, ctx.testRunId);
    if (text(provider.providerStatus) === 'suspended') {
        return { ok: false, reason: 'Usta askıda.', code: 'provider_suspended' };
    }
    const profile = await loadTrustProfile(ctx.providerId);
    const trustCheck = evaluateTrustRestrictions(profile, ctx);
    if (!trustCheck.ok)
        return trustCheck;
    const mandatoryTraining = text(profile?.mandatoryTrainingStatus);
    if (mandatoryTraining === 'incomplete' || mandatoryTraining === 'overdue') {
        return { ok: false, reason: 'Zorunlu eğitim tamamlanmamış.', code: 'mandatory_training_incomplete' };
    }
    if (text(profile?.documentComplianceStatus) === 'invalid') {
        return { ok: false, reason: 'Usta belgeleri geçerli değil.', code: 'document_compliance_invalid' };
    }
    const certifications = await loadActiveCertifications(ctx.providerId, ctx.testRunId);
    const mandatoryCourses = Array.isArray(profile?.requiredCourseIds)
        ? profile?.requiredCourseIds
        : await defaultMandatoryCourseIds(ctx.environment, ctx.testRunId);
    const trainingCheck = evaluateMandatoryTraining(certifications, mandatoryCourses, ctx.category);
    if (!trainingCheck.ok)
        return trainingCheck;
    if (ctx.isEmergency === true) {
        const hasEmergency = certifications.some((c) => text(c.competency).toLowerCase().includes('acil')
            || text(c.courseId).includes('acil'));
        if (!hasEmergency && !certifications.some((c) => text(c.competency) === 'Genel')) {
            return { ok: false, reason: 'Acil iş yetkinliği bulunmuyor.', code: 'emergency_competency_missing' };
        }
        void hasEmergency;
    }
    return { ok: true };
}
async function defaultMandatoryCourseIds(environment, testRunId) {
    let query = db().collection('academy_courses').where('mandatory', '==', true).limit(20);
    if (environment === 'sandbox' && testRunId) {
        query = query.where('testRunId', '==', testRunId);
    }
    const snap = await query.get();
    if (snap.empty) {
        return [
            'academy_cleanza_system',
            'academy_customer_comm',
            'academy_evidence',
            'academy_otp_closure',
            'academy_reschedule',
            'academy_privacy',
            'academy_incident',
        ];
    }
    return snap.docs.map((d) => d.id);
}
async function assertProviderOperationalEligibility(provider, ctx) {
    const result = await validateProviderOperationalEligibility(provider, ctx);
    if (!result.ok) {
        throw new https_1.HttpsError('failed-precondition', result.reason);
    }
}
function rebuildTrustFromEvents(events) {
    const parsed = events.map((e) => ({
        eventType: text(e.eventType),
        eventKey: text(e.eventKey),
        occurredAt: e.occurredAt instanceof Date
            ? e.occurredAt
            : new Date(String(e.occurredAt ?? Date.now())),
        weight: Number(e.weight ?? 1),
        metadata: e.metadata ?? {},
        excludeFromScore: e.excludeFromScore === true,
        riskOverride: text(e.riskOverride),
    }));
    return (0, provider_trust_core_1.calculateTrustScore)(parsed);
}
