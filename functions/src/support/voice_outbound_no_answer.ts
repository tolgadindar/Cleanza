/**
 * Closes the CRM case of an outbound Elif call that reached nobody, so it does
 * not sit in "Ekip bekliyor" forever (owner, 2026-12-10: "Evet, kapat ve
 * düzelt"). Closing a case never stops follow-up calls: those run on their own
 * records (users.outreachCalls, provider_quick_leads, customer_quick_leads).
 *
 * Two ways in: the ElevenLabs webhook (voice_call_webhook.ts) and, in case no
 * webhook arrives, a sweep run by providerOnboardingNurtureCron.
 */
import { FieldValue } from 'firebase-admin/firestore';
import { appendCaseActivity, resolveCrmCaseSystemCore } from '../admin/crm_workspace';
import { adminFirestore } from '../test_accounts/admin_sdk';

type Json = Record<string, unknown>;

export const NO_ANSWER_RESOLUTION_CODE = 'auto_resolved_no_answer';
export const NO_ANSWER_SWEEP_AFTER_MS = 2 * 3600_000;

/** Statuses nobody on the team has picked up; anything else is left to them. */
const UNTOUCHED_STATUSES = ['waiting_for_internal_team', 'new', 'assigned'];
const SWEEP_SOURCES = ['voice_ai_outbound', 'voice_ai_outbound_custom'];

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function millisOf(value: unknown): number | null {
  if (value instanceof Date) return value.getTime();
  const toMillis = (value as { toMillis?: () => number } | null | undefined)?.toMillis;
  return typeof toMillis === 'function' ? (value as { toMillis: () => number }).toMillis() : null;
}

/** A customer who asked to be called back is never closed unreached: nothing would call them again. */
function isCustomerSupportRequest(data: Json): boolean {
  return Array.isArray(data.tags) && data.tags.includes('customer_support');
}

/** Returns true when this call closed the case. Safe to run twice. */
export async function closeUnansweredOutboundCase(params: {
  caseId: string;
  conversationId: string;
  /** Plain words for the CRM note, after "Ulaşılamadı: ". */
  detail: string;
}): Promise<boolean> {
  const { caseId, conversationId, detail } = params;
  const db = adminFirestore();
  const ref = db.collection('crm_cases').doc(caseId);
  const current = (await ref.get()).data() as Json | undefined;
  if (!current || !UNTOUCHED_STATUSES.includes(text(current.status)) || isCustomerSupportRequest(current)) {
    return false;
  }
  const resolved = await resolveCrmCaseSystemCore({
    caseId,
    resolutionCode: NO_ANSWER_RESOLUTION_CODE,
    extraMetadata: { source: 'voice_ai_outbound' },
  });
  if (!resolved.ok) return false;
  await ref.set(
    { outboundCallCompletedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
  await appendCaseActivity({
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
export async function sweepUnansweredOutboundCases(nowMs: number): Promise<number> {
  const snap = await adminFirestore()
    .collection('crm_cases')
    .where('status', '==', 'waiting_for_internal_team')
    .limit(300)
    .get();
  let closed = 0;
  for (const doc of snap.docs) {
    const data = doc.data() as Json;
    if (!SWEEP_SOURCES.includes(text(data.source))) continue;
    if (data.outboundCallTriggered !== true || data.outboundCallCompletedAt || data.isTestData === true) continue;
    const calledAt = millisOf(data.outboundCallAt);
    if (calledAt == null || nowMs - calledAt < NO_ANSWER_SWEEP_AFTER_MS) continue;
    const done = await closeUnansweredOutboundCase({
      caseId: doc.id,
      conversationId: text(data.outboundCallConversationId),
      detail: 'aramadan 2 saat sonra görüşme kaydı gelmedi.',
    });
    if (done) closed += 1;
  }
  return closed;
}
