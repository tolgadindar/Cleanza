/**
 * The SMS that carries the personal sign-up link (owner, 2026-12-10:
 * "başvurunuz alınmıştır, linke tıklayarak başvurunuza devam edebilirsiniz").
 * Informational only, no campaign content (İYS).
 *
 * Who gets it: an applicant whose number has no account anyone can sign in to.
 * Never test data, never someone who asked us to stop; at most one a day and
 * three in total per number (provider_signup_sms/{phone hash}, server only).
 *
 * Two ways out, neither sends on its own after a deploy:
 *  - new applications: only while system_settings/providerSignupSms.enabled;
 *  - older ones: a staff call, which only counts (dryRun) unless told to send.
 * Both replace the older "open your account" SMS of provider_document_nudge.ts
 * for that person, so nobody gets two.
 */
import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { isInternalOrTestEmail } from '../admin/incomplete_signups';
import { assertStaffPermission, loadStaffContext, writeStaffAudit } from '../admin/staff_permissions';
import { isWithinSmsHours, SMS_MAX_CHARS } from '../marketplace/provider_document_nudge';
import { PROVIDER_QUICK_LEADS_COLLECTION } from '../marketplace/provider_quick_lead';
import { NOTIFICATION_SMS_SECRETS } from '../notifications/notification_secrets';
import { sendSmsNotification } from '../notifications/sms_provider';
import { sanitizeDisplayName } from './phone_otp';
import { phoneIdentityKey } from './phone_identity_registry';
import { isValidTurkishMobileE164, normalizePhoneE164 } from './phone_verification_core';
import { createSignupLinkForLead, leadAccount, signupLinkUrl } from './provider_signup_link';

const db = () => admin.firestore();
type Json = Record<string, unknown>;

export const SIGNUP_SMS_COLLECTION = 'provider_signup_sms';
export const SIGNUP_SMS_MAX_TOTAL = 3;
export const SIGNUP_SMS_MIN_GAP_MS = 24 * 60 * 60 * 1000;
/** A queued application older than this is left to the staff send. */
const QUEUE_MAX_AGE_MS = 72 * 60 * 60 * 1000;
const MAX_PER_RUN = 100;

/** Approved by Tolga 2026-12-10. The link must survive: the name is dropped first. */
export function signupSmsText(firstName: string, url: string): string {
  const rest = `usta başvurunuz alınmıştır. Devam etmek için tıklayın: ${url}`;
  const named = `Cleanza: Merhaba ${firstName}, ${rest}`;
  return firstName && named.length <= SMS_MAX_CHARS ? named : `Cleanza: Merhaba, ${rest}`;
}

export type SkipReason = 'no_phone' | 'test' | 'opt_out' | 'has_account' | 'limit_reached' | 'sent_today';

interface Target {
  leadId: string;
  phone: string;
  firstName: string;
  /** The unused account the application form opened, if any. */
  formAccountUid: string;
}

function millis(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  const t = value as { toMillis?: () => number } | null | undefined;
  return t && typeof t.toMillis === 'function' ? t.toMillis() : 0;
}

function isTestLead(lead: Json): boolean {
  const email = String(lead.email ?? '');
  return lead.isTestData === true || (!!email && isInternalOrTestEmail(email));
}

function optedOut(lead: Json): boolean {
  return (lead.followUp as Json | undefined)?.optOut === true;
}

function limitReason(state: Json, nowMs: number): SkipReason | null {
  if ((Number(state.count) || 0) >= SIGNUP_SMS_MAX_TOTAL) return 'limit_reached';
  return nowMs - millis(state.lastSentAt) < SIGNUP_SMS_MIN_GAP_MS ? 'sent_today' : null;
}

const stateRef = (phone: string) => db().collection(SIGNUP_SMS_COLLECTION).doc(phoneIdentityKey(phone));

/** `leads`: every application from this number, newest first. Reads only. */
async function evaluate(
  phone: string,
  leads: { id: string; data: Json }[],
  nowMs: number,
): Promise<{ target: Target } | { skip: SkipReason }> {
  if (leads.some((l) => isTestLead(l.data))) return { skip: 'test' };
  if (leads.some((l) => optedOut(l.data))) return { skip: 'opt_out' };
  const limit = limitReason(((await stateRef(phone).get()).data() ?? {}) as Json, nowMs);
  if (limit) return { skip: limit };
  const newest = leads[0];
  const account = await leadAccount(newest.data, phone);
  if (account.kind === 'taken') return { skip: 'has_account' };
  const formAccountUid = account.kind === 'form_account' ? account.uid : '';
  if (formAccountUid) {
    const user = ((await db().collection('users').doc(formAccountUid).get()).data() ?? {}) as Json;
    if (user.outreachOptOut === true) return { skip: 'opt_out' };
    if (user.isTestData === true) return { skip: 'test' };
  }
  return {
    target: {
      leadId: newest.id,
      phone,
      firstName: sanitizeDisplayName(newest.data.fullName).split(' ')[0] ?? '',
      formAccountUid,
    },
  };
}

/** Everyone the staff send would reach now. Writes nothing. */
export async function planSignupSms(nowMs: number) {
  const snap = await db().collection(PROVIDER_QUICK_LEADS_COLLECTION).orderBy('createdAt', 'desc').limit(1000).get();
  const byPhone = new Map<string, { id: string; data: Json }[]>();
  const skipped: Partial<Record<SkipReason, number>> = {};
  const skip = (reason: SkipReason) => (skipped[reason] = (skipped[reason] ?? 0) + 1);
  for (const doc of snap.docs) {
    const data = doc.data() as Json;
    const phone = normalizePhoneE164(data.phone);
    if (!phone || !isValidTurkishMobileE164(phone)) {
      skip('no_phone');
      continue;
    }
    byPhone.set(phone, [...(byPhone.get(phone) ?? []), { id: doc.id, data }]);
  }
  const targets: Target[] = [];
  for (const [phone, leads] of byPhone) {
    const result = await evaluate(phone, leads, nowMs);
    if ('skip' in result) skip(result.skip);
    else targets.push(result.target);
  }
  return { applications: snap.docs.length, targets, skipped };
}

/** The older nudge SMS ("open your account", "upload documents") stands down. */
async function silenceOlderSms(target: Target, nowMs: number): Promise<void> {
  await db()
    .collection(PROVIDER_QUICK_LEADS_COLLECTION)
    .doc(target.leadId)
    .set({ documentNudge: { state: 'done', reason: 'signup_link_sms' } }, { merge: true });
  if (target.formAccountUid) {
    await db().collection('users').doc(target.formAccountUid).set({ documentNudgeSmsAt: new Date(nowMs) }, { merge: true });
  }
}

async function sendOne(target: Target, createdBy: string, nowMs: number): Promise<'sent' | 'failed' | 'skipped'> {
  const ref = stateRef(target.phone);
  // Claimed first: two runs at once cannot send twice.
  const count = await db().runTransaction(async (tx) => {
    const state = ((await tx.get(ref)).data() ?? {}) as Json;
    if (limitReason(state, nowMs)) return 0;
    const next = (Number(state.count) || 0) + 1;
    tx.set(ref, { count: next, lastSentAt: new Date(nowMs) }, { merge: true });
    return next;
  });
  if (!count) return 'skipped';
  const link = await createSignupLinkForLead(target.leadId, createdBy, nowMs);
  if (!link.created) return 'skipped';
  await silenceOlderSms(target, nowMs);
  const result = await sendSmsNotification({ toPhone: target.phone, message: signupSmsText(target.firstName, link.url) });
  const sent = result.status === 'sent';
  // An SMS that never left does not use up one of the three.
  if (!sent) await ref.set({ count: count - 1, lastError: result.errorCode ?? result.status }, { merge: true });
  await db()
    .collection(PROVIDER_QUICK_LEADS_COLLECTION)
    .doc(target.leadId)
    .set(
      { signupSms: { queued: false, status: result.status, ...(sent ? { sentAt: new Date(nowMs), count } : {}) } },
      { merge: true },
    );
  console.log('PROVIDER_SIGNUP_SMS', { leadId: target.leadId, status: result.status });
  return sent ? 'sent' : 'failed';
}

async function autoSendEnabled(): Promise<boolean> {
  return (await db().collection('system_settings').doc('providerSignupSms').get()).data()?.enabled === true;
}

async function evaluateLead(leadId: string, nowMs: number): Promise<Target | null> {
  const lead = (await db().collection(PROVIDER_QUICK_LEADS_COLLECTION).doc(leadId).get()).data() as Json | undefined;
  const phone = normalizePhoneE164(lead?.phone);
  if (!lead || !phone || !isValidTurkishMobileE164(phone)) return null;
  const result = await evaluate(phone, [{ id: leadId, data: lead }], nowMs);
  return 'target' in result ? result.target : null;
}

/**
 * Called when the application form is submitted. Sends at once in SMS hours,
 * otherwise leaves it for the morning run. Never throws: the application is
 * already saved.
 */
export async function queueSignupSmsForApplication(leadId: string, nowMs = Date.now()): Promise<void> {
  try {
    if (!(await autoSendEnabled())) return;
    const target = await evaluateLead(leadId, nowMs);
    if (!target) return;
    await silenceOlderSms(target, nowMs);
    await db()
      .collection(PROVIDER_QUICK_LEADS_COLLECTION)
      .doc(leadId)
      .set({ signupSms: { queued: true } }, { merge: true });
    if (isWithinSmsHours(nowMs)) await sendOne(target, 'application', nowMs);
  } catch (error) {
    console.error('PROVIDER_SIGNUP_SMS_QUEUE_FAILED', {
      leadId,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

/** Applications that arrived outside SMS hours. */
export async function sendQueuedSignupSms(nowMs: number): Promise<number> {
  if (!isWithinSmsHours(nowMs) || !(await autoSendEnabled())) return 0;
  const snap = await db()
    .collection(PROVIDER_QUICK_LEADS_COLLECTION)
    .where('createdAt', '>=', new Date(nowMs - QUEUE_MAX_AGE_MS))
    .limit(200)
    .get();
  let sent = 0;
  for (const doc of snap.docs) {
    if (((doc.data() as Json).signupSms as Json | undefined)?.queued !== true) continue;
    const target = await evaluateLead(doc.id, nowMs);
    if (target && (await sendOne(target, 'application', nowMs)) === 'sent') sent += 1;
  }
  return sent;
}

/** Staff: `{dryRun: true}` (the default) counts; `{dryRun: false}` sends. */
export async function sendProviderSignupSmsHandler(request: CallableRequest) {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  assertStaffPermission(await loadStaffContext(request), 'providers.approve');
  const dryRun = request.data?.dryRun !== false;
  const nowMs = Date.now();
  const plan = await planSignupSms(nowMs);
  const summary = {
    ok: true,
    dryRun,
    applications: plan.applications,
    eligible: plan.targets.length,
    skipped: plan.skipped,
    sampleText: signupSmsText('Ahmet', signupLinkUrl('x'.repeat(16))),
  };
  if (dryRun) return summary;
  if (!isWithinSmsHours(nowMs)) {
    throw new HttpsError('failed-precondition', 'SMS yalnız 09.00 ile 21.00 arasında gönderilir.');
  }
  let sent = 0;
  let failed = 0;
  for (const target of plan.targets.slice(0, MAX_PER_RUN)) {
    const outcome = await sendOne(target, request.auth.uid, nowMs);
    if (outcome === 'sent') sent += 1;
    if (outcome === 'failed') failed += 1;
  }
  await writeStaffAudit({
    action: 'provider_signup_sms_send',
    actorUid: request.auth.uid,
    targetType: 'provider_quick_leads',
    sent,
    failed,
  });
  return { ...summary, sent, failed };
}

export const sendProviderSignupSms = onCall(
  { enforceAppCheck: true, secrets: [...NOTIFICATION_SMS_SECRETS], timeoutSeconds: 300 },
  sendProviderSignupSmsHandler,
);

export const providerSignupSmsCron = onSchedule(
  { schedule: 'every 15 minutes', timeZone: 'Europe/Istanbul', secrets: [...NOTIFICATION_SMS_SECRETS] },
  async () => {
    const sent = await sendQueuedSignupSms(Date.now());
    if (sent > 0) console.log('PROVIDER_SIGNUP_SMS_RUN', { sent });
  },
);
