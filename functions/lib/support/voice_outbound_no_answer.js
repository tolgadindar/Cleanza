"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NO_ANSWER_SWEEP_AFTER_MS = exports.NO_ANSWER_RESOLUTION_CODE = void 0;
exports.closeUnansweredOutboundCase = closeUnansweredOutboundCase;
exports.sweepUnansweredOutboundCases = sweepUnansweredOutboundCases;
/**
 * Closes the CRM case of an outbound Elif call that reached nobody, so it does
 * not sit in "Ekip bekliyor" forever (owner, 2026-12-10: "Evet, kapat ve
 * düzelt"). Closing a case never stops follow-up calls: those run on their own
 * records (users.outreachCalls, provider_quick_leads, customer_quick_leads).
 *
 * Two ways in: the ElevenLabs webhook (voice_call_webhook.ts) and, in case no
 * webhook arrives, a sweep run by providerOnboardingNurtureCron.
 */
const firestore_1 = require("firebase-admin/firestore");
const crm_workspace_1 = require("../admin/crm_workspace");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
exports.NO_ANSWER_RESOLUTION_CODE = 'auto_resolved_no_answer';
exports.NO_ANSWER_SWEEP_AFTER_MS = 2 * 3600000;
/** Statuses nobody on the team has picked up; anything else is left to them. */
const UNTOUCHED_STATUSES = ['waiting_for_internal_team', 'new', 'assigned'];
const SWEEP_SOURCES = ['voice_ai_outbound', 'voice_ai_outbound_custom'];
function text(value) {
    return String(value ?? '').trim();
}
function millisOf(value) {
    if (value instanceof Date)
        return value.getTime();
    const toMillis = value?.toMillis;
    return typeof toMillis === 'function' ? value.toMillis() : null;
}
/** A customer who asked to be called back is never closed unreached: nothing would call them again. */
function isCustomerSupportRequest(data) {
    return Array.isArray(data.tags) && data.tags.includes('customer_support');
}
/** Returns true when this call closed the case. Safe to run twice. */
async function closeUnansweredOutboundCase(params) {
    const { caseId, conversationId, detail } = params;
    const db = (0, admin_sdk_1.adminFirestore)();
    const ref = db.collection('crm_cases').doc(caseId);
    const current = (await ref.get()).data();
    if (!current || !UNTOUCHED_STATUSES.includes(text(current.status)) || isCustomerSupportRequest(current)) {
        return false;
    }
    const resolved = await (0, crm_workspace_1.resolveCrmCaseSystemCore)({
        caseId,
        resolutionCode: exports.NO_ANSWER_RESOLUTION_CODE,
        extraMetadata: { source: 'voice_ai_outbound' },
    });
    if (!resolved.ok)
        return false;
    await ref.set({ outboundCallCompletedAt: firestore_1.FieldValue.serverTimestamp(), updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
    await (0, crm_workspace_1.appendCaseActivity)({
        caseId,
        action: 'note_added',
        actorStaffId: 'system',
        actorRole: 'system',
        targetType: 'case',
        targetId: caseId,
        // No `kind`: the usta calling rules count activities with a kind as calls.
        metadata: { source: 'voice_ai_outbound', notePreview: `Ulaşılamadı: ${detail}`, conversationId: conversationId || null },
        environment: text(current.environment) === 'sandbox' ? 'sandbox' : 'live',
        testRunId: text(current.testRunId),
        correlation: `no_answer_${caseId}`,
    });
    console.log('VOICE_OUTBOUND_CASE_CLOSED_UNREACHED', { caseId });
    return true;
}
/**
 * Backup for calls whose result never arrived. Only cases where a call really
 * went out (`outboundCallTriggered`) more than two hours ago are closed.
 */
async function sweepUnansweredOutboundCases(nowMs) {
    const snap = await (0, admin_sdk_1.adminFirestore)()
        .collection('crm_cases')
        .where('status', '==', 'waiting_for_internal_team')
        .limit(300)
        .get();
    let closed = 0;
    for (const doc of snap.docs) {
        const data = doc.data();
        if (!SWEEP_SOURCES.includes(text(data.source)))
            continue;
        if (data.outboundCallTriggered !== true || data.outboundCallCompletedAt || data.isTestData === true)
            continue;
        const calledAt = millisOf(data.outboundCallAt);
        if (calledAt == null || nowMs - calledAt < exports.NO_ANSWER_SWEEP_AFTER_MS)
            continue;
        const done = await closeUnansweredOutboundCase({
            caseId: doc.id,
            conversationId: text(data.outboundCallConversationId),
            detail: 'aramadan 2 saat sonra görüşme kaydı gelmedi.',
        });
        if (done)
            closed += 1;
    }
    return closed;
}
