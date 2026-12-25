/**
 * One SMS to an usta who may now sell and has no product yet. Text and rules
 * approved by the owner 2026-12-11; change them only with a new approval.
 *
 * Who gets it: approved usta + finance profile approved for invoice + no
 * product listing in any state. Never a test account, never someone who asked
 * us to stop, never twice (providerFinancePrivate/{uid}.firstProductSms,
 * server only). 09:00-21:00 only.
 *
 * Nothing happens after a deploy: the hourly run does nothing until
 * system_settings/firstProductSms.enabled is true, and even then it only
 * counts (writes `lastRun`) until `dryRun` is set to false.
 */
import { onSchedule } from 'firebase-functions/v2/scheduler';

import { isInternalOrTestEmail } from '../admin/incomplete_signups';
import { isValidTurkishMobileE164, normalizePhoneE164 } from '../identity/phone_verification_core';
import { NOTIFICATION_SMS_SECRETS } from '../notifications/notification_secrets';
import { sendSmsNotification } from '../notifications/sms_provider';
import { canInvoiceBuyer } from '../payments/provider_finance_private';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { isWithinSmsHours } from './provider_document_nudge';
import { isApprovedProviderDoc } from './provider_match_helpers';

const db = () => adminFirestore();
type Json = Record<string, unknown>;

export const FIRST_PRODUCT_SMS =
  "Cleanza: Hesabiniz onaylandi. Ilk urununuzu uygulamada Urunlerim'den ekleyin.";
export const FIRST_PRODUCT_SMS_SETTINGS = 'firstProductSms';
const MAX_PER_RUN = 50;

export type FirstProductSkip =
  | 'test'
  | 'not_approved'
  | 'opt_out'
  | 'no_phone'
  | 'already_sent'
  | 'has_listing';

/** Everything but the listing check, which needs a query. Null = may get it. */
export function firstProductSmsSkip(user: Json, finance: Json): FirstProductSkip | null {
  if (
    finance.isTestData === true ||
    user.isTestData === true ||
    user.isTestAccount === true ||
    isInternalOrTestEmail(String(user.email ?? ''))
  ) {
    return 'test';
  }
  if (!canInvoiceBuyer(finance) || !isApprovedProviderDoc({ uid: '', ...user })) return 'not_approved';
  if (user.outreachOptOut === true) return 'opt_out';
  // Claimed before sending, so a run that died mid-way never sends a second one.
  if ((finance.firstProductSms as Json | undefined)?.claimedAt) return 'already_sent';
  return userPhone(user) ? null : 'no_phone';
}

function userPhone(user: Json): string {
  const phone = normalizePhoneE164(user.phoneNumberE164 ?? user.phoneNumber) ?? '';
  return isValidTurkishMobileE164(phone) ? phone : '';
}

async function hasListing(uid: string): Promise<boolean> {
  return !(await db().collection('productListings').where('providerId', '==', uid).limit(1).get()).empty;
}

/** Who would get it now. Reads only. */
export async function planFirstProductSms() {
  const snap = await db()
    .collection('providerFinancePrivate')
    .where('reviewStatus', '==', 'approved_for_invoice')
    .limit(500)
    .get();
  const targets: { uid: string; phone: string }[] = [];
  const skipped: Partial<Record<FirstProductSkip, number>> = {};
  for (const doc of snap.docs) {
    const finance = doc.data() as Json;
    const user = ((await db().collection('users').doc(doc.id).get()).data() ?? {}) as Json;
    const skip = firstProductSmsSkip(user, finance) ?? ((await hasListing(doc.id)) ? 'has_listing' : null);
    if (skip) skipped[skip] = (skipped[skip] ?? 0) + 1;
    else targets.push({ uid: doc.id, phone: userPhone(user) });
  }
  return { candidates: snap.docs.length, targets, skipped };
}

async function sendOne(uid: string, phone: string, nowMs: number): Promise<boolean> {
  const ref = db().collection('providerFinancePrivate').doc(uid);
  const claimed = await db().runTransaction(async (tx) => {
    const state = ((await tx.get(ref)).data()?.firstProductSms ?? {}) as Json;
    if (state.claimedAt) return false;
    tx.set(ref, { firstProductSms: { claimedAt: new Date(nowMs) } }, { merge: true });
    return true;
  });
  if (!claimed) return false;
  const result = await sendSmsNotification({ toPhone: phone, message: FIRST_PRODUCT_SMS });
  await ref.set({ firstProductSms: { status: result.status } }, { merge: true });
  console.log('FIRST_PRODUCT_SMS', { uid, status: result.status });
  return result.status === 'sent';
}

/** One hourly pass. Returns null when switched off. */
export async function runFirstProductSms(nowMs: number) {
  const settingsRef = db().collection('system_settings').doc(FIRST_PRODUCT_SMS_SETTINGS);
  const settings = ((await settingsRef.get()).data() ?? {}) as Json;
  if (settings.enabled !== true) return null;
  const dryRun = settings.dryRun !== false;
  const plan = await planFirstProductSms();
  let sent = 0;
  if (!dryRun && isWithinSmsHours(nowMs)) {
    for (const target of plan.targets.slice(0, MAX_PER_RUN)) {
      if (await sendOne(target.uid, target.phone, nowMs)) sent += 1;
    }
  }
  const lastRun = {
    at: new Date(nowMs),
    dryRun,
    candidates: plan.candidates,
    eligible: plan.targets.length,
    sent,
    skipped: plan.skipped,
  };
  // update, not merge: last run's skip counts must not linger.
  await settingsRef.update({ lastRun });
  return lastRun;
}

export const firstProductSmsCron = onSchedule(
  { schedule: 'every 60 minutes', timeZone: 'Europe/Istanbul', secrets: [...NOTIFICATION_SMS_SECRETS] },
  async () => {
    const run = await runFirstProductSms(Date.now());
    if (run) console.log('FIRST_PRODUCT_SMS_RUN', { dryRun: run.dryRun, eligible: run.eligible, sent: run.sent });
  },
);
