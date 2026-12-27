/**
 * One SMS, once, to the ustas on a fixed list whose tax and payment details
 * are missing. The text only says what is missing in the member's own account
 * and advertises nothing, because it is sent as informational content. Change
 * it only with the owner's approval of the exact words.
 *
 * The list lives in system_settings/taxInfoSms.uids (server only), never here.
 * Nothing happens after a deploy: the run does nothing until `enabled` is true,
 * and then it only counts and checks the Netgsm login until `dryRun` is false.
 *
 * Never twice: the run is claimed in a transaction before the request leaves,
 * and all messages go in that single request. Netgsm refusing the login is
 * checked before the claim, so a refused login does not use up the attempt.
 */
import { onSchedule } from 'firebase-functions/v2/scheduler';

import { isInternalOrTestEmail } from '../admin/incomplete_signups';
import { isValidTurkishMobileE164, normalizePhoneE164 } from '../identity/phone_verification_core';
import { createNotificationForUser } from '../notifications/notification_engine';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import { sendPushToUser } from '../notifications/push_provider';
import { checkNetgsmAccess, sendInfoSmsBatch } from '../notifications/sms_provider';
import { isCompleteFinanceProfile } from '../payments/provider_finance_private';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { isWithinSmsHours } from './provider_document_nudge';
import { isApprovedProviderDoc } from './provider_match_helpers';

const db = () => adminFirestore();
type Json = Record<string, unknown>;

export const TAX_INFO_SMS =
  'Cleanza: Hesabinizda vergi ve odeme bilgisi (IBAN) eksik. Uygulamada Profil > Vergi & Odeme Bilgileri bolumunden tamamlayin. SMS istemezseniz 08503031235';
export const TAX_INFO_SMS_SETTINGS = 'taxInfoSms';
/** A longer list than the approved one is a mistake, not a bigger campaign. */
export const TAX_INFO_MAX_LIST = 22;

export type TaxInfoSkip =
  | 'no_account'
  | 'test'
  | 'closed'
  | 'not_approved'
  | 'opt_out'
  | 'already_filled'
  | 'no_phone'
  | 'same_phone';

function userPhone(user: Json): string {
  const phone = normalizePhoneE164(user.phoneNumberE164 || user.phoneNumber || user.phone) ?? '';
  return isValidTurkishMobileE164(phone) ? phone : '';
}

/** Null = may get it. */
export function taxInfoSmsSkip(user: Json | undefined, finance: Json): TaxInfoSkip | null {
  if (!user) return 'no_account';
  if (
    finance.isTestData === true ||
    user.isTestData === true ||
    user.isTestAccount === true ||
    isInternalOrTestEmail(String(user.email ?? ''))
  ) {
    return 'test';
  }
  const review = String(finance.reviewStatus ?? '');
  const status = String(user.providerStatus ?? '').trim().toLowerCase();
  if (['rejected', 'suspended', 'closed'].includes(status) || user.isActive === false || review === 'suspended') {
    return 'closed';
  }
  if (!isApprovedProviderDoc({ uid: '', ...user })) return 'not_approved';
  if (user.outreachOptOut === true) return 'opt_out';
  if (review.startsWith('pending_') || review.startsWith('approved') || isCompleteFinanceProfile(finance)) return 'already_filled';
  return userPhone(user) ? null : 'no_phone';
}

/** Who would get it now. Reads only. */
export async function planTaxInfoSms(uids: string[]) {
  const phones = new Set<string>();
  const targets: { uid: string; phone: string }[] = [];
  const skipped: Partial<Record<TaxInfoSkip, number>> = {};
  for (const uid of new Set(uids)) {
    const user = (await db().collection('users').doc(uid).get()).data() as Json | undefined;
    const finance = ((await db().collection('providerFinancePrivate').doc(uid).get()).data() ?? {}) as Json;
    let skip = taxInfoSmsSkip(user, finance);
    const phone = skip ? '' : userPhone(user as Json);
    if (!skip && phones.has(phone)) skip = 'same_phone';
    if (skip) {
      skipped[skip] = (skipped[skip] ?? 0) + 1;
      continue;
    }
    phones.add(phone);
    targets.push({ uid, phone });
  }
  return { targets, skipped };
}

/** One pass. Returns null when switched off or already used. */
export async function runTaxInfoSms(nowMs: number) {
  const ref = db().collection('system_settings').doc(TAX_INFO_SMS_SETTINGS);
  const settings = ((await ref.get()).data() ?? {}) as Json;
  if (settings.enabled !== true || settings.claimedAt) return null;

  const dryRun = settings.dryRun !== false;
  const uids = Array.isArray(settings.uids) ? settings.uids.map(String).filter(Boolean) : [];
  const listOk = uids.length > 0 && uids.length <= TAX_INFO_MAX_LIST;
  const access = await checkNetgsmAccess();
  const plan = listOk ? await planTaxInfoSms(uids) : { targets: [], skipped: {} };
  const lastRun: Json = {
    at: new Date(nowMs),
    dryRun,
    listed: uids.length,
    listOk,
    eligible: plan.targets.length,
    skipped: plan.skipped,
    netgsmAccess: access,
    status: 'counted',
  };

  if (!dryRun && access.ok && plan.targets.length > 0 && isWithinSmsHours(nowMs)) {
    const claimed = await db().runTransaction(async (tx) => {
      const now = ((await tx.get(ref)).data() ?? {}) as Json;
      if (now.enabled !== true || now.dryRun !== false || now.claimedAt) return false;
      tx.set(ref, { claimedAt: new Date(nowMs), claimedUids: plan.targets.map((t) => t.uid) }, { merge: true });
      return true;
    });
    if (!claimed) return null;
    const result = await sendInfoSmsBatch({ toPhones: plan.targets.map((t) => t.phone), message: TAX_INFO_SMS });
    lastRun.status = result.status;
    lastRun.errorCode = result.errorCode ?? null;
    lastRun.jobId = result.jobId ?? null;
  }
  // A count or a refused login switches itself off: repeated failed logins could
  // lock the account that also sends the sign-in codes.
  await ref.update(dryRun || !access.ok || !listOk ? { lastRun, enabled: false } : { lastRun });
  return lastRun;
}

/**
 * The same reminder as an in-app notification, push and e-mail, for when the SMS
 * cannot go out. Own switch, system_settings/taxInfoReminder: { enabled, dryRun,
 * uids }, same rules: off by default, counts first, claimed once, never repeated.
 */
export const TAX_INFO_REMINDER_SETTINGS = 'taxInfoReminder';
export const TAX_INFO_REMINDER = {
  title: 'Vergi ve ödeme bilgileriniz eksik',
  body:
    'Cleanza hesabınızda vergi ve ödeme bilgisi (IBAN) eksik. Bu bilgiler tamamlanmadan ' +
    'teklif veremezsiniz. Uygulamada Profil > Vergi & Ödeme Bilgileri bölümünden ekleyebilirsiniz.',
  actionRoute: '/provider_home',
  emailSubject: 'Cleanza | Vergi ve ödeme bilgileriniz eksik',
};

export async function runTaxInfoReminder(nowMs: number) {
  const ref = db().collection('system_settings').doc(TAX_INFO_REMINDER_SETTINGS);
  const settings = ((await ref.get()).data() ?? {}) as Json;
  if (settings.enabled !== true || settings.claimedAt) return null;

  const dryRun = settings.dryRun !== false;
  const uids = Array.isArray(settings.uids) ? [...new Set(settings.uids.map(String).filter(Boolean))] : [];
  const listOk = uids.length > 0 && uids.length <= TAX_INFO_MAX_LIST;
  const targets: string[] = [];
  for (const uid of listOk ? uids : []) {
    const user = (await db().collection('users').doc(uid).get()).data() as Json | undefined;
    const finance = ((await db().collection('providerFinancePrivate').doc(uid).get()).data() ?? {}) as Json;
    const skip = taxInfoSmsSkip(user, finance);
    if (!skip || skip === 'no_phone') targets.push(uid);
  }
  const lastRun: Json = { at: new Date(nowMs), dryRun, listOk, eligible: targets.length, status: 'counted' };
  if (dryRun || !listOk) {
    await ref.update({ lastRun, enabled: false });
    return lastRun;
  }
  if (targets.length === 0 || !isWithinSmsHours(nowMs)) {
    await ref.update({ lastRun });
    return lastRun;
  }

  const claimed = await db().runTransaction(async (tx) => {
    const now = ((await tx.get(ref)).data() ?? {}) as Json;
    if (now.enabled !== true || now.dryRun !== false || now.claimedAt) return false;
    tx.set(ref, { claimedAt: new Date(nowMs), claimedUids: targets }, { merge: true });
    return true;
  });
  if (!claimed) return null;

  let notified = 0;
  let failed = 0;
  const push = { sent: 0, no_token: 0, failed: 0 };
  for (const uid of targets) {
    try {
      const { title, body, actionRoute, emailSubject } = TAX_INFO_REMINDER;
      const id = await createNotificationForUser(
        uid,
        'financeProfileIncomplete',
        { title, body, actionRoute, emailSubject },
        { notificationId: `${uid}_taxInfoReminder`, channelAllowlist: ['inApp', 'email'] },
      );
      // Null = the usta switched these notifications off; then no push either.
      if (!id) continue;
      notified += 1;
      push[(await sendPushToUser(uid, title, body, { type: 'finance' })).status] += 1;
    } catch (error) {
      failed += 1;
      console.error('TAX_INFO_REMINDER_FAILED', { message: error instanceof Error ? error.message : String(error) });
    }
  }
  Object.assign(lastRun, { status: 'sent', notified, failed, push });
  await ref.update({ lastRun, enabled: false });
  return lastRun;
}

export const taxInfoSmsCron = onSchedule(
  {
    schedule: 'every 10 minutes',
    timeZone: 'Europe/Istanbul',
    retryCount: 0,
    maxInstances: 1,
    timeoutSeconds: 300,
    secrets: [...NOTIFICATION_CHANNEL_SECRETS],
  },
  async () => {
    const reminder = await runTaxInfoReminder(Date.now());
    if (reminder) console.log('TAX_INFO_REMINDER_RUN', reminder);
    const run = await runTaxInfoSms(Date.now());
    if (run) {
      console.log('TAX_INFO_SMS_RUN', {
        dryRun: run.dryRun,
        eligible: run.eligible,
        netgsmAccess: run.netgsmAccess,
        status: run.status,
        errorCode: run.errorCode,
      });
    }
  },
);
