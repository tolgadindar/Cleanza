/**
 * Early document SMS for new ustas (owner decision 2026-12-06: "Ustalar hızlı
 * kayıt olunca belge yüklemeleri için SMS ile belgeleri tamamlamalarını
 * isteyin"; texts approved by Tolga the same day).
 *
 * Two gaps it closes; everything later stays with provider_onboarding_nurture.ts
 * (day-1 SMS, day-3/7 Elif call, day-8 suspension):
 * 1. Ad form applicants (provider_quick_leads, no account yet) got no message
 *    at all: SMS 1 a few minutes after the application, SMS 2 a day later if
 *    they still have no account. At most 2 SMS per lead.
 * 2. Quick-signup accounts got their first SMS only after 24 hours: one SMS
 *    ~15 minutes after sign-up naming the missing documents.
 *
 * SMS only between 09:00 and 21:00 Istanbul time. Every send is claimed in a
 * transaction before the SMS goes out, so a retry or an overlapping run never
 * sends the same SMS twice (a failed send is recorded, never retried).
 * WhatsApp is not automated (no WhatsApp Business API here); staff use the
 * CRM's one-tap WhatsApp follow-up (ProviderOnboardingGuide.whatsappMessage).
 */
import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { phoneIdentityKey } from '../identity/phone_identity_registry';
import { normalizePhoneE164 } from '../identity/phone_verification_core';
import { NOTIFICATION_SMS_SECRETS } from '../notifications/notification_secrets';
import { sendSmsNotification } from '../notifications/sms_provider';
import { PROVIDER_QUICK_LEADS_COLLECTION } from './provider_quick_lead';

const db = () => admin.firestore();
type Json = Record<string, unknown>;

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;

/** Nothing created before this moment is ever messaged (no backlog blast). */
export const DOCUMENT_NUDGE_LAUNCH_MS = Date.parse('2026-12-06T16:00:00Z');

export const LEAD_FIRST_SMS_AFTER_MS = 5 * MINUTE_MS;
export const LEAD_SECOND_SMS_AFTER_MS = 24 * HOUR_MS;
export const LEAD_MIN_GAP_MS = 20 * HOUR_MS;
/** A lead older than this is no longer messaged at all. */
export const LEAD_MAX_AGE_MS = 72 * HOUR_MS;
export const ACCOUNT_SMS_AFTER_MS = 15 * MINUTE_MS;
/** After this the day-1 SMS of provider_onboarding_nurture.ts takes over. */
export const ACCOUNT_SMS_BEFORE_MS = 20 * HOUR_MS;
export const SMS_START_HOUR = 9;
export const SMS_END_HOUR = 21;
const MAX_SMS_PER_RUN = 40;
const ISTANBUL_OFFSET_MS = 3 * HOUR_MS; // Türkiye: UTC+3 all year

const PROVIDER_HOST = 'https://cleanza-app-35ca2.web.app';

// Netgsm's OTP endpoint (sms_provider.ts) sends a single SMS only: longer texts
// fail with netgsm_20 (seen live 2026-12-07 with 168/178-char texts). Keep every
// text <= SMS_MAX_CHARS; Tolga approved these shortened texts on 2026-12-07.
export const SMS_MAX_CHARS = 150;

// 2026-12-09 (Tolga approved): first contact asks for the account, not the
// documents — the old "upload ID, residence and criminal record" text left
// almost every lead without an account. Documents follow from the account SMS
// and the onboarding nurture.
export const LEAD_SMS =
  'Cleanza: Usta başvurun alındı. Telefonunla 1 dakikada hesabını aç, ' +
  `bölgendeki işleri gör. Belgeleri sonra yüklersin: ${PROVIDER_HOST}`;

// Same labels as provider_onboarding_nurture.ts ALWAYS_REQUIRED_DOCS
// (canonical list: lib/core/services/provider_document_status.dart).
const ALWAYS_REQUIRED_DOCS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'identity_document', label: 'Kimlik Belgesi' },
  { id: 'residence_address_document', label: 'İkamet Adresi Belgesi' },
  { id: 'criminal_record_document', label: 'Adli Sicil Kaydı' },
];

export function accountSms(missingDocsText: string): string {
  return (
    `Cleanza: Kaydınız tamam. ${missingDocsText} yükleyin, ` +
    `başvurunuz incelensin: ${PROVIDER_HOST}`
  );
}

export function millisOf(value: unknown): number | null {
  if (typeof value === 'number') return value;
  if (value instanceof Date) return value.getTime();
  const t = value as { toMillis?: () => number } | null | undefined;
  return t && typeof t.toMillis === 'function' ? t.toMillis() : null;
}

export function isWithinSmsHours(nowMs: number): boolean {
  const hour = new Date(nowMs + ISTANBUL_OFFSET_MS).getUTCHours();
  return hour >= SMS_START_HOUR && hour < SMS_END_HOUR;
}

/** Uploaded and not rejected, same rule as provider_document_status.dart. */
export function missingDocumentLabels(user: Json): string[] {
  const docs = (user.verificationDocuments as Json | undefined) ?? {};
  return ALWAYS_REQUIRED_DOCS.filter((d) => {
    const entry = docs[d.id] as Json | undefined;
    return !entry || entry.status === 'rejected';
  }).map((d) => d.label);
}

export type NudgeDecision =
  | { kind: 'send'; step: number }
  | { kind: 'wait' }
  | { kind: 'done'; reason: string };

/** Ad-form lead (no account). `hasAccount`: the phone already has a Cleanza account. */
export function decideLeadNudge(lead: Json, hasAccount: boolean, nowMs: number): NudgeDecision {
  const createdAt = millisOf(lead.createdAt);
  if (createdAt == null || createdAt < DOCUMENT_NUDGE_LAUNCH_MS) return { kind: 'done', reason: 'before_launch' };
  if (lead.status === 'registered' || lead.registeredUid || hasAccount) {
    return { kind: 'done', reason: 'has_account' };
  }
  if ((lead.followUp as Json | undefined)?.optOut === true) return { kind: 'done', reason: 'opt_out' };
  if (typeof lead.phone !== 'string' || !normalizePhoneE164(lead.phone)) return { kind: 'done', reason: 'no_phone' };
  const nudge = (lead.documentNudge as Json | undefined) ?? {};
  const sent = Number(nudge.smsCount) || 0;
  if (sent >= 2) return { kind: 'done', reason: 'finished' };
  if (nowMs - createdAt > LEAD_MAX_AGE_MS) return { kind: 'done', reason: 'too_old' };
  const dueAt =
    sent === 0
      ? createdAt + LEAD_FIRST_SMS_AFTER_MS
      : Math.max(createdAt + LEAD_SECOND_SMS_AFTER_MS, (millisOf(nudge.lastSentAt) ?? 0) + LEAD_MIN_GAP_MS);
  if (nowMs < dueAt || !isWithinSmsHours(nowMs)) return { kind: 'wait' };
  return { kind: 'send', step: sent };
}

function isApprovedOrBlocked(user: Json): boolean {
  const status = String(user.providerStatus ?? '').trim();
  return (
    user.isProviderApproved === true ||
    status === 'approved' ||
    status === 'suspended' ||
    status === 'rejected' ||
    status === 'closed'
  );
}

/** Quick-signup account: one SMS ~15 minutes after sign-up when documents are missing. */
export function decideAccountNudge(user: Json, nowMs: number): NudgeDecision {
  const createdAt = millisOf(user.createdAt);
  if (createdAt == null || createdAt < DOCUMENT_NUDGE_LAUNCH_MS) return { kind: 'done', reason: 'before_launch' };
  if (user.userType !== 'provider') return { kind: 'done', reason: 'not_provider' };
  if (user.documentNudgeSmsAt != null) return { kind: 'done', reason: 'already_sent' };
  if (isApprovedOrBlocked(user)) return { kind: 'done', reason: 'approved_or_blocked' };
  if (user.outreachOptOut === true) return { kind: 'done', reason: 'opt_out' };
  if (missingDocumentLabels(user).length === 0) return { kind: 'done', reason: 'documents_uploaded' };
  if (!normalizePhoneE164(user.phoneNumberE164 ?? user.phoneNumber)) return { kind: 'done', reason: 'no_phone' };
  if (nowMs - createdAt >= ACCOUNT_SMS_BEFORE_MS) return { kind: 'done', reason: 'nurture_takes_over' };
  if (nowMs - createdAt < ACCOUNT_SMS_AFTER_MS || !isWithinSmsHours(nowMs)) return { kind: 'wait' };
  return { kind: 'send', step: 0 };
}

async function hasAccountForPhone(phone: string): Promise<boolean> {
  const snap = await db().collection('phone_identity_claims').doc(phoneIdentityKey(phone)).get();
  return snap.exists && snap.data()?.status === 'active';
}

async function runLeadNudges(nowMs: number, budget: { left: number }): Promise<number> {
  const since = new Date(Math.max(nowMs - LEAD_MAX_AGE_MS, DOCUMENT_NUDGE_LAUNCH_MS));
  const snap = await db().collection(PROVIDER_QUICK_LEADS_COLLECTION).where('createdAt', '>=', since).orderBy('createdAt').get();
  let sent = 0;
  for (const doc of snap.docs) {
    if (budget.left <= 0) break;
    const lead = doc.data() as Json;
    if ((lead.documentNudge as Json | undefined)?.state === 'done') continue;
    const phone = normalizePhoneE164(lead.phone);
    const hasAccount = phone ? await hasAccountForPhone(phone) : false;
    const decision = decideLeadNudge(lead, hasAccount, nowMs);
    if (decision.kind === 'wait') continue;
    if (decision.kind === 'done') {
      await doc.ref.set({ documentNudge: { ...((lead.documentNudge as Json) ?? {}), state: 'done', reason: decision.reason } }, { merge: true });
      continue;
    }
    // Claim first: a concurrent run or a retry can never send this step again.
    const claimed = await db().runTransaction(async (tx) => {
      const fresh = await tx.get(doc.ref);
      const current = ((fresh.data()?.documentNudge as Json | undefined) ?? {}) as Json;
      if ((Number(current.smsCount) || 0) !== decision.step) return false;
      tx.set(
        doc.ref,
        { documentNudge: { ...current, smsCount: decision.step + 1, lastSentAt: new Date(nowMs), state: 'active' } },
        { merge: true },
      );
      return true;
    });
    if (!claimed || !phone) continue;
    budget.left -= 1;
    const result = await sendSmsNotification({ toPhone: phone, message: LEAD_SMS });
    if (result.status !== 'sent') {
      await doc.ref.set({ documentNudge: { lastError: result.status } }, { merge: true });
    } else {
      sent += 1;
    }
    console.log('PROVIDER_LEAD_DOCUMENT_SMS', { leadId: doc.id, step: decision.step, status: result.status });
  }
  return sent;
}

async function runAccountNudges(nowMs: number, budget: { left: number }): Promise<number> {
  const since = new Date(Math.max(nowMs - ACCOUNT_SMS_BEFORE_MS, DOCUMENT_NUDGE_LAUNCH_MS));
  // Single-field range query (no composite index); userType is checked in decideAccountNudge.
  const snap = await db().collection('users').where('createdAt', '>=', since).orderBy('createdAt').get();
  let sent = 0;
  for (const doc of snap.docs) {
    if (budget.left <= 0) break;
    const user = doc.data() as Json;
    if (decideAccountNudge(user, nowMs).kind !== 'send') continue;
    const claimed = await db().runTransaction(async (tx) => {
      const fresh = await tx.get(doc.ref);
      if (!fresh.exists || fresh.data()?.documentNudgeSmsAt != null) return false;
      // lastOnboardingReminderAt keeps provider_onboarding_nurture.ts's 20-hour spacing.
      tx.set(
        doc.ref,
        {
          documentNudgeSmsAt: new Date(nowMs),
          lastOnboardingReminderAt: admin.firestore.Timestamp.fromMillis(nowMs),
        },
        { merge: true },
      );
      return true;
    });
    if (!claimed) continue;
    budget.left -= 1;
    const phone = normalizePhoneE164(user.phoneNumberE164 ?? user.phoneNumber);
    if (!phone) continue;
    const result = await sendSmsNotification({
      toPhone: phone,
      message: accountSms(missingDocumentLabels(user).join(', ')),
    });
    if (result.status === 'sent') sent += 1;
    else await doc.ref.set({ documentNudgeSmsError: result.status }, { merge: true });
    console.log('PROVIDER_ACCOUNT_DOCUMENT_SMS', { providerId: doc.id, status: result.status });
  }
  return sent;
}

export const providerDocumentNudgeCron = onSchedule(
  {
    schedule: 'every 10 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [...NOTIFICATION_SMS_SECRETS],
  },
  async () => {
    const nowMs = Date.now();
    if (!isWithinSmsHours(nowMs)) return;
    const budget = { left: MAX_SMS_PER_RUN };
    const leads = await runLeadNudges(nowMs, budget);
    const accounts = await runAccountNudges(nowMs, budget);
    if (leads + accounts > 0) console.log('PROVIDER_DOCUMENT_NUDGE_RUN', { leads, accounts });
  },
);
