"use strict";
/**
 * Phase 16 — warranty, damage, dispute pure logic (testable).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PRIVATE_DENY = exports.DISPUTE_STATUS_TRANSITIONS = exports.DEFAULT_WARRANTY_POLICY = void 0;
exports.text = text;
exports.isJobValidlyClosed = isJobValidlyClosed;
exports.computeWarrantyStartAt = computeWarrantyStartAt;
exports.computeWarrantyState = computeWarrantyState;
exports.isIssueCovered = isIssueCovered;
exports.canTransitionDisputeStatus = canTransitionDisputeStatus;
exports.duplicateClaimKey = duplicateClaimKey;
exports.trustEventForDecision = trustEventForDecision;
exports.shouldRecordTrustOnOpenAllegation = shouldRecordTrustOnOpenAllegation;
exports.requiresManualDecisionForSeverity = requiresManualDecisionForSeverity;
exports.requiresSupervisorForRefund = requiresSupervisorForRefund;
exports.sanitizeDisputeProjection = sanitizeDisputeProjection;
exports.customerDisputeBadges = customerDisputeBadges;
exports.providerSafeMessage = providerSafeMessage;
exports.DEFAULT_WARRANTY_POLICY = {
    warrantyDays: 30,
    maxClaimWindowDays: 45,
    coveredIssues: [
        'incomplete_work',
        'poor_quality',
        'recurring_problem',
        'property_damage',
        'missing_item',
        'wrong_material',
        'missing_equipment',
    ],
    excludedIssues: ['overcharge_question', 'provider_behavior'],
    highValueReviewThresholdMinor: 500000,
    requiresDamageReview: true,
};
exports.DISPUTE_STATUS_TRANSITIONS = {
    opened: ['triage', 'waiting_for_customer', 'waiting_for_provider', 'evidence_review'],
    triage: ['waiting_for_customer', 'waiting_for_provider', 'evidence_review', 'decision_pending'],
    waiting_for_customer: ['waiting_for_provider', 'evidence_review', 'decision_pending'],
    waiting_for_provider: ['waiting_for_customer', 'evidence_review', 'decision_pending'],
    evidence_review: ['expert_review', 'correction_offered', 'decision_pending'],
    expert_review: ['correction_offered', 'decision_pending'],
    correction_offered: ['correction_scheduled', 'decision_pending'],
    correction_scheduled: ['correction_in_progress', 'decision_pending'],
    correction_in_progress: ['awaiting_confirmation', 'decision_pending'],
    awaiting_confirmation: ['resolved', 'decision_pending', 'reopened'],
    decision_pending: ['resolved', 'correction_offered'],
    resolved: ['closed', 'reopened'],
    closed: ['reopened'],
    reopened: ['triage', 'evidence_review', 'decision_pending'],
};
exports.PRIVATE_DENY = new Set([
    'iban',
    'taxNumber',
    'identityNumber',
    'homeAddress',
    'subMerchantKey',
    'fullAddress',
    'addressLine',
    'exactAddress',
    'internalNotes',
    'fraudFlags',
    'trustScore',
    'riskLevel',
]);
function text(value) {
    return String(value ?? '').trim();
}
function isJobValidlyClosed(job) {
    const status = text(job.status);
    return job.completedAt != null || status === 'completed';
}
function computeWarrantyStartAt(job) {
    const raw = job.completedAt ?? job.closedAt ?? job.otpConfirmedAt;
    if (!raw)
        return null;
    if (raw instanceof Date)
        return raw;
    const parsed = new Date(String(raw));
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}
function computeWarrantyState(params) {
    const policy = params.policy ?? exports.DEFAULT_WARRANTY_POLICY;
    const now = params.now ?? new Date();
    if (params.voided)
        return { state: 'voided', expiresAt: null, withinClaimWindow: false };
    if (!isJobValidlyClosed(params.job)) {
        return { state: 'not_applicable', expiresAt: null, withinClaimWindow: false };
    }
    const start = computeWarrantyStartAt(params.job);
    if (!start)
        return { state: 'not_applicable', expiresAt: null, withinClaimWindow: false };
    const expiresAt = new Date(start.getTime() + policy.warrantyDays * 86400000);
    const claimWindowEnd = new Date(start.getTime() + policy.maxClaimWindowDays * 86400000);
    const withinClaimWindow = now <= claimWindowEnd;
    if (params.resolved)
        return { state: 'resolved', expiresAt, withinClaimWindow };
    if (params.underReview)
        return { state: 'under_review', expiresAt, withinClaimWindow };
    if (params.hasOpenClaim)
        return { state: 'claim_open', expiresAt, withinClaimWindow };
    if (now > expiresAt)
        return { state: 'expired', expiresAt, withinClaimWindow };
    return { state: 'active', expiresAt, withinClaimWindow };
}
function isIssueCovered(issueType, policy = exports.DEFAULT_WARRANTY_POLICY) {
    return policy.coveredIssues.includes(issueType);
}
function canTransitionDisputeStatus(from, to) {
    if (from === to)
        return true;
    return (exports.DISPUTE_STATUS_TRANSITIONS[from] ?? []).includes(to);
}
function duplicateClaimKey(jobId, customerId, issueType) {
    return `${jobId}:${customerId}:${issueType}`;
}
function trustEventForDecision(outcome, resolution) {
    if (resolution === 'claim_rejected')
        return 'complaint_rejected';
    if (resolution === 'correction_completed')
        return 'correction_resolved_clean';
    if (resolution === 'correction_approved')
        return null;
    if (outcome === 'provider_fault')
        return 'complaint_upheld';
    if (outcome === 'customer_fault')
        return 'complaint_rejected';
    if (outcome === 'no_fault' || outcome === 'insufficient_evidence')
        return 'complaint_rejected';
    if (outcome === 'shared_fault')
        return 'dispute_resolved_neutral';
    if (outcome === 'goodwill_resolution')
        return 'dispute_resolved_neutral';
    return null;
}
function shouldRecordTrustOnOpenAllegation() {
    return false;
}
function requiresManualDecisionForSeverity(severity) {
    return severity === 'major' || severity === 'critical';
}
function requiresSupervisorForRefund(amountMinor, thresholdMinor) {
    return amountMinor >= thresholdMinor;
}
function sanitizeDisputeProjection(data) {
    const out = {};
    for (const [key, value] of Object.entries(data)) {
        if (exports.PRIVATE_DENY.has(key))
            continue;
        out[key] = value;
    }
    return out;
}
function customerDisputeBadges(status) {
    return switchStatusBadge(status);
}
function switchStatusBadge(status) {
    switch (status) {
        case 'opened':
        case 'triage':
            return ['Talebiniz alındı'];
        case 'waiting_for_customer':
            return ['Sizden bilgi bekleniyor'];
        case 'waiting_for_provider':
            return ['Usta yanıtı bekleniyor'];
        case 'evidence_review':
        case 'expert_review':
            return ['İnceleme devam ediyor'];
        case 'correction_offered':
        case 'correction_scheduled':
            return ['Ücretsiz düzeltme planlanıyor'];
        case 'correction_in_progress':
            return ['Düzeltme devam ediyor'];
        case 'awaiting_confirmation':
            return ['Onayınız bekleniyor'];
        case 'decision_pending':
            return ['Karar aşamasında'];
        case 'resolved':
            return ['Çözüldü'];
        case 'closed':
            return ['Kapatıldı'];
        case 'reopened':
            return ['Yeniden inceleniyor'];
        default:
            return ['İşlemde'];
    }
}
function providerSafeMessage(status) {
    switch (status) {
        case 'waiting_for_provider':
            return 'Bir müşteri talebi için yanıtınız bekleniyor.';
        case 'correction_scheduled':
            return 'Ücretsiz düzeltme randevusu planlandı.';
        case 'correction_in_progress':
            return 'Düzeltme işi devam ediyor.';
        default:
            return 'Açık bir talep üzerinde çalışılıyor.';
    }
}
