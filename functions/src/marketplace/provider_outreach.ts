/**
 * The only automated way to phone an usta account: gathers the call history
 * (including calls made while they were still a quick-form lead, matched by
 * phone), reads how earlier calls went, asks provider_outreach_policy.ts
 * whether a call is polite, and only then lets Elif dial. Two callers:
 *   - provider_onboarding_nurture.ts (5-minute cron, new sign-ups)
 *   - providerOutreachAutomation below: the office (CRM Nöbetçisi / İK) can
 *     only ASK for a call; the server decides.
 *
 * State on users/{uid}: `outreachCalls` (history with outcomes),
 * `outreachOptOut` (they asked us to stop — permanent), `outreachHandedToOwner`
 * (Elif passed them on to the owner: no more application calls).
 */
import { onRequest } from 'firebase-functions/v2/https';
import { CRM_AUTOMATION_KEY, nextCaseNumber, safeEqualStrings } from '../admin/crm_workspace';
import { phoneIdentityKey } from '../identity/phone_identity_registry';
import { PROVIDER_FORM_SIGNUP_SOURCE } from '../identity/provider_form_account';
import { normalizePhoneE164 } from '../identity/phone_verification_core';
import {
  ELEVENLABS_API_KEY,
  fetchUstaCall,
  providerApplicationFollowUpInstructions,
  providerLeadFollowUpInstructions,
  providerOnboardingCallCaseId,
  triggerProviderApplicationFollowUpCall,
} from '../support/voice_outbound_satisfaction_call';
import { linesWantOwner } from '../support/voice_handoff';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { PRODUCT_SERVICES } from './product_order_core';
import { providerHasAnyCategory, ProviderUserDoc } from './provider_match_helpers';
import {
  CallOutcome,
  decideOutreach,
  ONBOARDING_MAX_AGE_MS,
  OUTREACH_REASONS,
  OutreachCall,
  OutreachDecision,
  OutreachFacts,
  OutreachReason,
  saysDoNotCall,
} from './provider_outreach_policy';
import { PROVIDER_QUICK_LEADS_COLLECTION } from './provider_quick_lead';

type Json = Record<string, unknown>;

const db = () => adminFirestore();

/**
 * Script for the product call. Empty until the owner approves a text; while it
 * is empty every `urun_ekle` request is refused with `script_not_approved`.
 */
export const PRODUCT_CALL_TOPIC_PENDING_APPROVAL: string = '';

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function millisOf(value: unknown): number | null {
  if (value instanceof Date) return value.getTime();
  const t = value as { toMillis?: () => number } | null | undefined;
  return t && typeof t.toMillis === 'function' ? t.toMillis() : null;
}

// Mirrors lib/core/services/provider_document_status.dart's
// ProviderDocumentType.alwaysRequired — canonical list lives there; this is
// the minimal server-side check needed to know whether to keep nagging
// (category-specific belge requirements aren't checked here, only the
// always-required three every usta needs regardless of specialty).
const ALWAYS_REQUIRED_DOCS: Array<{ id: string; label: string }> = [
  { id: 'identity_document', label: 'Kimlik Belgesi' },
  { id: 'residence_address_document', label: 'İkamet Adresi Belgesi' },
  { id: 'criminal_record_document', label: 'Adli Sicil Kaydı' },
];

export function isProviderApproved(user: Json): boolean {
  const status = text(user.providerStatus);
  return (
    user.isProviderApproved === true ||
    status === 'approved' ||
    user.providerTier === 'approved' ||
    (user.canReceiveJobs === true && user.canSubmitOffers === true)
  );
}

export function isProviderBlocked(user: Json): boolean {
  const status = text(user.providerStatus);
  return status === 'suspended' || status === 'rejected' || status === 'closed';
}

/** Not uploaded, or rejected and waiting for a new upload (same rule as provider_document_status.dart). */
export function missingRequiredDocs(user: Json): Array<{ id: string; label: string }> {
  const docs = (user.verificationDocuments as Json | undefined) ?? {};
  return ALWAYS_REQUIRED_DOCS.filter((d) => !docs[d.id] || isRejectedDoc(docs[d.id]));
}

const isRejectedDoc = (entry: unknown) => (entry as Json | undefined)?.status === 'rejected';

/** The usta did upload; a document of theirs was turned down. */
export function hasRejectedDoc(user: Json): boolean {
  const docs = (user.verificationDocuments as Json | undefined) ?? {};
  return ALWAYS_REQUIRED_DOCS.some((d) => isRejectedDoc(docs[d.id]));
}

// Mirrors lib/models/user_model.dart's `needsProviderInterview` getter — a
// provider created via the phone-OTP quick-signup (provider_quick_signup_screen
// / provisionProviderSession) has no category/city at all until they complete
// ProviderInterviewScreen, which the post-login router already re-opens
// automatically next time they sign back in (canonical_post_auth_resolver.dart).
// Found 2026-10-11: this earlier stage wasn't checked here at all, so a
// quick-signup provider who never returned to finish the interview was both
// invisible in the CRM queue (separate fix) AND never nudged by this cron.
export function missingInterview(user: Json): boolean {
  if (user.interviewCompleted === true) return false;
  const categories = user.serviceCategories as unknown[] | undefined;
  return !categories || categories.length === 0;
}

function phoneOf(user: Json): string {
  return normalizePhoneE164(user.phoneNumberE164 ?? user.phoneNumber) ?? '';
}

export function outreachFacts(
  uid: string,
  user: Json,
  extra: {
    nowMs: number;
    calls: OutreachCall[];
    listingCount: number;
    optedOut?: boolean;
    calledByStaff?: boolean;
    handedToOwner?: boolean;
  },
): OutreachFacts {
  return {
    nowMs: extra.nowMs,
    createdAtMs: millisOf(user.createdAt),
    isTestAccount: user.isTestAccount === true || user.isTestData === true,
    optedOut: extra.optedOut === true || user.outreachOptOut === true,
    calledByStaff: extra.calledByStaff === true,
    handedToOwner: extra.handedToOwner === true || user.outreachHandedToOwner === true,
    hasPhone: Boolean(phoneOf(user)),
    isApproved: isProviderApproved(user),
    isBlocked: isProviderBlocked(user),
    onboardingIncomplete: missingInterview(user) || missingRequiredDocs(user).length > 0,
    hasProductTrade: providerHasAnyCategory(
      { ...user, uid } as unknown as ProviderUserDoc,
      Object.keys(PRODUCT_SERVICES),
    ),
    listingCount: extra.listingCount,
    productScriptApproved: PRODUCT_CALL_TOPIC_PENDING_APPROVAL.trim().length > 0,
    calls: extra.calls,
  };
}

// ------------------------------------------------------------- call history

function readLedger(user: Json): OutreachCall[] {
  const raw = (user.outreachCalls as Json[] | undefined) ?? [];
  return raw.map((c) => ({
    at: millisOf(c.at) ?? 0,
    reason: (text(c.reason) || 'manual') as OutreachCall['reason'],
    conversationId: text(c.conversationId) || null,
    outcome: (text(c.outcome) || null) as CallOutcome | null,
  }));
}

const toStored = (c: OutreachCall): Json => ({
  at: new Date(c.at),
  reason: c.reason,
  conversationId: c.conversationId,
  outcome: c.outcome,
});

const SAME_CALL_MS = 5 * 60_000;

/** One entry per real call: same conversation id, or logged within 5 minutes. */
export function mergeCalls(primary: OutreachCall[], others: OutreachCall[]): OutreachCall[] {
  const merged = primary.map((c) => ({ ...c }));
  for (const call of others) {
    const same = merged.find(
      (m) =>
        (m.conversationId && m.conversationId === call.conversationId) || Math.abs(m.at - call.at) < SAME_CALL_MS,
    );
    if (!same) merged.push({ ...call });
    else {
      same.outcome = same.outcome ?? call.outcome;
      same.conversationId = same.conversationId ?? call.conversationId;
    }
  }
  return merged.sort((a, b) => a.at - b.at);
}

/** A call staff started from the CRM ("Özel AI Araması"). */
export type ManualCall = { providerId: string; phone: string; at: number; conversationId: string | null };

/** Matched by providerId, or by phone when staff typed only a number. */
export function manualCallsFor(manual: ManualCall[], uid: string, phone: string): OutreachCall[] {
  return manual
    .filter((m) => (m.providerId ? m.providerId === uid : Boolean(phone) && m.phone === phone))
    .map((m) => ({ at: m.at, reason: 'manual', conversationId: m.conversationId, outcome: null }));
}

export async function loadManualCalls(nowMs: number): Promise<ManualCall[]> {
  const snap = await db()
    .collection('crm_cases')
    .where('createdAt', '>=', new Date(nowMs - ONBOARDING_MAX_AGE_MS))
    .orderBy('createdAt', 'desc')
    .limit(1000)
    .get();
  const calls: ManualCall[] = [];
  for (const doc of snap.docs) {
    const c = doc.data() as Json;
    if (c.caseType !== 'custom_ai_call' || c.outboundCallTriggered !== true || c.customerId) continue;
    const providerId = text(c.providerId);
    const conversationId = text(c.outboundCallConversationId) || null;
    let phone = text(c.targetPhoneE164);
    if (!providerId && !phone && conversationId) {
      // Older cases did not store the number: ask ElevenLabs once, then keep it.
      const report = await fetchUstaCall(conversationId);
      phone = report && report !== 'unreadable' ? (normalizePhoneE164(report.phone) ?? '') : '';
      if (phone) await doc.ref.set({ targetPhoneE164: phone }, { merge: true });
    }
    const at = millisOf(c.outboundCallAt) ?? millisOf(c.createdAt);
    if (at != null) calls.push({ providerId, phone, at, conversationId });
  }
  return calls;
}

/**
 * Calls the same person got as a quick-form lead for this application (from a
 * day before the account was opened). Their results are read again here, so a
 * "don't call me" said on the lead call counts for the account too.
 */
export function leadCallsAsOutreach(leads: Json[], accountCreatedAtMs: number | null): OutreachCall[] {
  const since = (accountCreatedAtMs ?? 0) - 24 * 3600_000;
  return leads
    .flatMap((lead) => ((lead.followUp as Json | undefined)?.calls as Json[] | undefined) ?? [])
    .map((c) => {
      const conversationId = text(c.conversationId) || null;
      return {
        at: millisOf(c.at) ?? 0,
        reason: 'belge_eksik' as const,
        conversationId,
        outcome: conversationId ? null : ('not_placed' as const),
      };
    })
    .filter((c) => c.at >= since);
}

/**
 * The CRM "Arandı" mark on a quick-form application: `calledAt`, or `status`
 * 'contacted' from before `calledAt` existed. An account's lead shows 'registered'.
 */
export function isMarkedCalled(lead: Json): boolean {
  return lead.calledAt != null || lead.status === 'contacted';
}

async function loadApplications(
  phone: string,
  accountCreatedAtMs: number | null,
): Promise<{ calls: OutreachCall[]; calledByStaff: boolean }> {
  const snap = await db().collection(PROVIDER_QUICK_LEADS_COLLECTION).where('phone', '==', phone).limit(5).get();
  const leads = snap.docs.map((d) => d.data() as Json);
  return { calls: leadCallsAsOutreach(leads, accountCreatedAtMs), calledByStaff: leads.some(isMarkedCalled) };
}

/**
 * One "first call" per phone number: the lead path and the account path both
 * take this claim, so someone who applies both ways is rung once.
 */
export function firstCallClaimRef(phone: string) {
  return db().collection('provider_first_call_claims').doc(phoneIdentityKey(phone));
}

export function isFirstCallClaimed(claim: Json | undefined, nowMs: number): boolean {
  const at = millisOf(claim?.at);
  return at != null && nowMs - at < 24 * 3600_000;
}

/** Onboarding calls logged on the CRM case before `outreachCalls` existed. */
async function loadLoggedCalls(uid: string): Promise<OutreachCall[]> {
  const snap = await db()
    .collection('crm_case_activities')
    .where('caseId', '==', providerOnboardingCallCaseId(uid))
    .limit(50)
    .get();
  const calls: OutreachCall[] = [];
  for (const doc of snap.docs) {
    const a = doc.data() as Json;
    const metadata = (a.metadata as Json | undefined) ?? {};
    const at = millisOf(a.createdAt);
    if (metadata.kind !== 'provider_onboarding' || at == null) continue;
    const conversationId = text(metadata.conversationId) || null;
    calls.push({ at, reason: 'belge_eksik', conversationId, outcome: conversationId ? null : 'no_answer' });
  }
  return calls;
}

const READ_RESULT_AFTER_MS = 3 * 60_000;
const GIVE_UP_ON_RESULT_MS = 24 * 3600_000;

async function readOutcomes(
  calls: OutreachCall[],
  nowMs: number,
): Promise<{ calls: OutreachCall[]; optOutConversationId: string | null; handedToOwner: boolean }> {
  let optOutConversationId: string | null = null;
  let handedToOwner = false;
  const out: OutreachCall[] = [];
  for (const call of calls) {
    if (call.outcome !== null || !call.conversationId || nowMs - call.at < READ_RESULT_AFTER_MS) {
      out.push(call);
      continue;
    }
    const report = await fetchUstaCall(call.conversationId);
    if (report === 'unreadable') out.push({ ...call, outcome: 'unreadable' });
    else if (report) {
      if (saysDoNotCall(report.userLines)) optOutConversationId = call.conversationId;
      if (linesWantOwner(report.agentLines, report.userLines)) handedToOwner = true;
      out.push({ ...call, outcome: report.outcome });
    } else {
      out.push(nowMs - call.at > GIVE_UP_ON_RESULT_MS ? { ...call, outcome: 'no_answer' } : call);
    }
  }
  return { calls: out, optOutConversationId, handedToOwner };
}

// ------------------------------------------------------------- the request

/** One open CRM case per usta telling staff that automation has stopped. */
async function askStaffToReach(uid: string, user: Json, why: string): Promise<void> {
  const ref = db().collection('crm_cases').doc(`provider_outreach_manual_${uid}`);
  if ((await ref.get()).exists) return;
  const name = text(user.fullName) || text(user.firstName) || text(user.displayName) || 'Usta';
  await ref.set({
    caseId: ref.id,
    caseNumber: await nextCaseNumber(),
    caseType: 'provider_onboarding_call',
    priority: 'high',
    status: 'waiting_for_internal_team',
    customerId: null,
    providerId: uid,
    jobId: null,
    assignedAgentId: null,
    assignedTeam: 'provider_operations',
    queue: 'provider_operations',
    subject: `Elle ulaşılmalı: ${name}`,
    description:
      why === 'results_unreadable'
        ? 'Elle ulaşılmalı: arama sonuçları okunamıyor (ElevenLabs yetkisi), otomatik aramalar durdu.'
        : 'Elle ulaşılmalı: otomatik arama hakkı doldu, ustanın belgeleri hâlâ eksik.',
    tags: ['provider_onboarding', 'manual_contact_required'],
    source: 'provider_outreach',
    environment: 'live',
    isTestData: false,
    testRunId: null,
    createdAt: adminFieldValue().serverTimestamp(),
    updatedAt: adminFieldValue().serverTimestamp(),
    resolvedAt: null,
    resolutionCode: null,
    isLocked: false,
  });
}

export type OutreachResult = { called: boolean; reason: string };

/** True once the sign-up link SMS of this application has actually left. */
export async function signupLinkSmsSent(leadId: string): Promise<boolean> {
  if (!leadId) return false;
  const lead = (await db().collection(PROVIDER_QUICK_LEADS_COLLECTION).doc(leadId).get()).data() as Json | undefined;
  return !!(lead?.signupSms as Json | undefined)?.sentAt;
}

/** Calls the usta if, and only if, the rules allow it right now. */
export async function requestProviderCall(params: {
  providerId: string;
  reason: OutreachReason;
  nowMs: number;
  note?: string;
  /** Pass when asking for many ustas in one run. */
  manualCalls?: ManualCall[];
}): Promise<OutreachResult> {
  const { providerId, reason, nowMs, note } = params;
  const ref = db().collection('users').doc(providerId);
  const snap = await ref.get();
  const user = (snap.data() ?? {}) as Json;
  if (!snap.exists || user.userType !== 'provider') return { called: false, reason: 'not_provider' };

  const listingCount =
    reason === 'urun_ekle'
      ? (await db().collection('productListings').where('providerId', '==', providerId).limit(1).get()).size
      : 0;
  // Refusals no call history could change; avoids reading it.
  const early = decideOutreach(reason, outreachFacts(providerId, user, { nowMs, calls: [], listingCount }));
  if (!early.call) return { called: false, reason: early.reason };

  const manual = params.manualCalls ?? (await loadManualCalls(nowMs));
  const applications = await loadApplications(phoneOf(user), millisOf(user.createdAt));
  const history = mergeCalls(readLedger(user), [
    ...manualCallsFor(manual, providerId, phoneOf(user)),
    ...(await loadLoggedCalls(providerId)),
    ...applications.calls,
  ]);
  const read = await readOutcomes(history, nowMs);

  // Decide and claim in one transaction: two requests never dial twice.
  const { decision, fresh } = await db().runTransaction(async (tx) => {
    const current = ((await tx.get(ref)).data() ?? {}) as Json;
    const stored = readLedger(current);
    const calls = mergeCalls(read.calls, stored);
    let verdict: OutreachDecision = decideOutreach(
      reason,
      outreachFacts(providerId, current, {
        nowMs,
        calls,
        listingCount,
        optedOut: read.optOutConversationId !== null,
        calledByStaff: applications.calledByStaff,
        handedToOwner: read.handedToOwner,
      }),
    );
    if (verdict.call && verdict.firstCall) {
      const claim = firstCallClaimRef(phoneOf(current));
      if (isFirstCallClaimed((await tx.get(claim)).data() as Json | undefined, nowMs)) {
        verdict = { call: false, reason: 'first_call_taken' };
      } else {
        tx.set(claim, { at: new Date(nowMs), providerId });
      }
    }
    if (verdict.call) calls.push({ at: nowMs, reason, conversationId: null, outcome: null });
    const update: Json = {};
    if (JSON.stringify(calls.map(toStored)) !== JSON.stringify(stored.map(toStored))) {
      update.outreachCalls = calls.map(toStored);
    }
    if (read.optOutConversationId && current.outreachOptOut !== true) {
      update.outreachOptOut = true;
      update.outreachOptOutAt = new Date(nowMs);
      update.outreachOptOutConversationId = read.optOutConversationId;
    }
    if (read.handedToOwner && current.outreachHandedToOwner !== true) update.outreachHandedToOwner = true;
    if (Object.keys(update).length > 0) tx.set(ref, update, { merge: true });
    return { decision: verdict, fresh: current };
  });

  if (!decision.call) {
    if (decision.needsHuman) await askStaffToReach(providerId, fresh, decision.reason);
    return { called: false, reason: decision.reason };
  }

  const needsInterview = missingInterview(fresh);
  const missing = missingRequiredDocs(fresh);
  const product = reason === 'urun_ekle';
  // An application-form account nobody has signed in to: the sign-up link comes first.
  const awaitsSignUp = fresh.signupSource === PROVIDER_FORM_SIGNUP_SOURCE && fresh.phoneVerified !== true;
  const instructions = product
    ? PRODUCT_CALL_TOPIC_PENDING_APPROVAL
    : awaitsSignUp
      ? providerLeadFollowUpInstructions(await signupLinkSmsSent(text(fresh.formLeadId)))
      : providerApplicationFollowUpInstructions({ needsInterview, missingDocumentIds: missing.map((d) => d.id) });
  const placed = await triggerProviderApplicationFollowUpCall({
    providerId,
    providerName: text(fresh.firstName) || text(fresh.displayName) || 'Usta',
    toNumber: phoneOf(fresh),
    instructions,
    spokenTopic: product ? 'usta hesabınız' : 'usta başvurunuz',
    missingDocumentsText: product
      ? 'Ürün ekleme araması'
      : needsInterview
        ? ''
        : missing.map((d) => d.label).join(', '),
  });

  await db().runTransaction(async (tx) => {
    const calls = readLedger(((await tx.get(ref)).data() ?? {}) as Json).map((c) =>
      c.at !== nowMs
        ? c
        : placed.ok
          ? { ...c, conversationId: placed.conversationId || null }
          : { ...c, outcome: 'not_placed' as const },
    );
    tx.set(ref, { outreachCalls: calls.map(toStored) }, { merge: true });
  });

  if (placed.ok && note) {
    await db().collection('crm_case_activities').doc().set({
      caseId: providerOnboardingCallCaseId(providerId),
      action: 'note_added',
      actorStaffId: 'system',
      actorRole: 'system',
      metadata: { source: 'office_outreach_request', reason, note },
      environment: 'live',
      isTestData: false,
      testRunId: null,
      createdAt: adminFieldValue().serverTimestamp(),
    });
  }
  console.log('PROVIDER_OUTREACH_CALL', { providerId, reason, placed: placed.ok });
  return placed.ok ? { called: true, reason } : { called: false, reason: 'call_failed' };
}

/**
 * Office automation: POST {providerId, reason, note?} with the
 * x-ofis-automation-key header (same key and pattern as
 * resolveCrmCaseAutomation). Answers {called: true, reason} or
 * {called: false, skipped, reason}.
 */
export const providerOutreachAutomation = onRequest(
  { cors: false, invoker: 'public', secrets: [CRM_AUTOMATION_KEY, ELEVENLABS_API_KEY] },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).send('method_not_allowed');
      return;
    }
    const providedKey = text(req.header('x-ofis-automation-key'));
    if (!providedKey || !safeEqualStrings(providedKey, CRM_AUTOMATION_KEY.value())) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    const body = (req.body ?? {}) as Json;
    const providerId = text(body.providerId);
    const reason = OUTREACH_REASONS.find((r) => r === body.reason);
    if (!providerId || providerId.includes('/') || !reason) {
      res.status(400).json({ error: 'invalid_request' });
      return;
    }
    try {
      const result = await requestProviderCall({
        providerId,
        reason,
        nowMs: Date.now(),
        note: text(body.note).slice(0, 500),
      });
      res.status(200).json(
        result.called
          ? { ok: true, called: true, reason: result.reason }
          : { ok: true, called: false, skipped: result.reason, reason: result.reason },
      );
    } catch (error) {
      console.error('PROVIDER_OUTREACH_FAILED', {
        providerId,
        message: error instanceof Error ? error.message : String(error),
      });
      res.status(500).json({ error: 'internal' });
    }
  },
);
