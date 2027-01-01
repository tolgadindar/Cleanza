/**
 * "Bugün kime ulaşalım": the team's daily list of ustas who are stuck before
 * they can work, and the one record of who reached them when.
 *
 * It sends nothing. Staff write or call, then mark the result; the next date
 * follows from that. Covers sign-up, documents and tax/IBAN. Missing or old
 * prices are in the price list (fixed_price_catalog.ts), ad applications
 * without an account in "Hızlı Başvurular".
 *
 * Contacts live in the server-only `ustaFollowUps/{uid}`; "yazmayın" is the same
 * `users.outreachOptOut` every other sender obeys.
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';
import { canonicalProvince } from '../admin/tr_provinces';
import { normalizePhoneE164 } from '../identity/phone_verification_core';
import { isApprovedFinanceProfile, isCompleteFinanceProfile } from '../payments/provider_finance_private';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { PRICE_STATS } from './fixed_price_stats';
import { displayNameOf, millisOf } from './provider_lead_follow_up';
import {
  isProviderApproved,
  isProviderBlocked,
  missingInterview,
  missingRequiredDocs,
} from './provider_outreach';
import { allDocs } from './query_pages';

type Json = Record<string, unknown>;
const db = () => adminFirestore();
const DAY_MS = 24 * 3600_000;
const ISTANBUL_OFFSET_MS = 3 * 3600_000; // Türkiye: UTC+3 all year

/** SMS, reminders and Elif work on a new sign-up until the day-8 stop. */
export const AUTOMATION_DAYS = 8;
/** Days to wait after the 1st, 2nd... contact without progress; then once a month. */
export const CONTACT_GAPS_DAYS = [1, 2, 4, 7] as const;
export const MONTHLY_GAP_DAYS = 30;
export const MAX_CONTACTS_PER_WEEK = 2;
/** Tries without an answer before a record may be proposed for clean-up. */
export const UNREACHABLE_TRIES = 3;
export const UNREACHABLE_MIN_DAYS = 14;

export const FOLLOW_UP_RESULTS = ['written', 'no_answer', 'talked', 'stop'] as const;
export type FollowUpResult = (typeof FOLLOW_UP_RESULTS)[number];
export type FollowUpStep = 'trade' | 'documents' | 'finance';
export type FollowUpContact = { at: number; result: FollowUpResult; step: FollowUpStep };

export type FollowUpNeed = { step: FollowUpStep; missing: string[]; rejected: boolean };

/** The one thing this usta has to do next; null when it is our turn or nothing is missing. */
export function followUpNeed(user: Json, finance: Json): FollowUpNeed | null {
  if (user.userType !== 'provider' || user.isTestAccount === true || user.isTestData === true) return null;
  if (isProviderBlocked(user) || user.duplicateOfUid) return null;
  if (!isProviderApproved(user)) {
    if (missingInterview(user)) return { step: 'trade', missing: [], rejected: false };
    const docs = (user.verificationDocuments as Json | undefined) ?? {};
    const missing = missingRequiredDocs(user);
    if (missing.length === 0) return null; // staff review
    return { step: 'documents', missing: missing.map((d) => d.label), rejected: missing.some((d) => docs[d.id]) };
  }
  if (isApprovedFinanceProfile(finance)) return null;
  const rejected = finance.reviewStatus === 'rejected';
  if (isCompleteFinanceProfile(finance) && !rejected) return null; // accounting's turn
  return { step: 'finance', missing: [], rejected };
}

const istanbulDay = (ms: number) => Math.floor((ms + ISTANBUL_OFFSET_MS) / DAY_MS);

/**
 * First Istanbul day on which the team may contact this usta again.
 * `automaticAt`: when a cron, Elif or the price list last reached them.
 */
export function nextContactDay(input: {
  createdAtMs: number;
  need: FollowUpNeed;
  contacts: FollowUpContact[];
  automaticAt: number[];
}): number {
  const { createdAtMs, need, contacts, automaticAt } = input;
  const all = [...contacts.map((c) => c.at), ...automaticAt].sort((a, b) => b - a);
  // An approved usta is past the sign-up reminders.
  let day = need.step === 'finance' ? 0 : istanbulDay(createdAtMs) + AUTOMATION_DAYS;
  const thisStep = contacts.filter((c) => c.step === need.step);
  if (thisStep.length > 0) {
    const gap = CONTACT_GAPS_DAYS[thisStep.length - 1] ?? MONTHLY_GAP_DAYS;
    day = Math.max(day, istanbulDay(Math.max(...thisStep.map((c) => c.at))) + gap);
  }
  if (all.length > 0) day = Math.max(day, istanbulDay(all[0]) + 1);
  // The weekly limit counts every channel.
  if (all.length >= MAX_CONTACTS_PER_WEEK) day = Math.max(day, istanbulDay(all[MAX_CONTACTS_PER_WEEK - 1]) + 7);
  return day;
}

/** Three tries without an answer since the last talk, both written and by phone, over two weeks. */
export function isUnreachable(contacts: FollowUpContact[], nowMs: number): boolean {
  const talked = Math.max(0, ...contacts.filter((c) => c.result === 'talked').map((c) => c.at));
  const tries = contacts.filter((c) => c.at > talked && c.result !== 'talked');
  return (
    tries.length >= UNREACHABLE_TRIES &&
    tries.some((c) => c.result === 'written') &&
    tries.some((c) => c.result === 'no_answer') &&
    nowMs - Math.min(...tries.map((c) => c.at)) >= UNREACHABLE_MIN_DAYS * DAY_MS
  );
}

const PROVIDER_LINK = 'https://cleanza-app-35ca2.web.app/?utm_source=whatsapp&utm_medium=crm&utm_campaign=usta_takip';

/** The text staff send; documents and account numbers are asked for in the app only. */
export function followUpMessage(name: string, need: FollowUpNeed): string {
  const first = /[@\d]/.test(name) || name === 'İsimsiz usta' ? '' : ` ${name.split(/\s+/)[0]}`;
  const hello = `Merhaba${first} Usta, Cleanza'dan yazıyoruz.`;
  const list = need.missing.join(', ');
  const ask = {
    trade: 'Hesabın açık ama hangi işleri yaptığın ve ilin eksik. Uygulamaya girip ikisini seçersen kaydın ilerler.',
    documents: need.rejected
      ? `Yüklediğin belgelerden bazıları onaylanmadı ya da eksik: ${list}. Uygulamada "Belgelerimi Yükle" bölümünden yeniden yükler misin?`
      : `Başvurunu inceleyebilmemiz için şu belgeler eksik: ${list}. Uygulamada "Belgelerimi Yükle" bölümünden yükleyebilirsin.`,
    finance: need.rejected
      ? 'Vergi ve IBAN bilgilerin onaylanmadı. Uygulamadan kontrol edip yeniden gönderir misin?'
      : 'Hesabın onaylı. Ödeme alabilmen için uygulamada vergi ve IBAN bilgilerini tamamlaman gerekiyor.',
  }[need.step];
  const safety = need.step === 'trade' ? '' : '\n\nGüvenliğin için bu bilgileri buradan gönderme, yalnız uygulamaya gir.';
  return `${hello}\n\n${ask}\n${PROVIDER_LINK}${safety}\n\nTakıldığın yeri buraya yazabilirsin. Mesaj istemiyorsan "yazmayın" demen yeterli.`;
}

export type FollowUpRow = {
  providerId: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  step: FollowUpStep;
  missing: string[];
  rejected: boolean;
  createdAtMs: number;
  contactCount: number;
  lastContactAtMs: number | null;
  lastResult: FollowUpResult | null;
  /** Staff may contact them today. */
  due: boolean;
  /** Milliseconds of the first day they may be contacted. */
  nextContactAtMs: number;
  unreachable: boolean;
  /** An approved usta carries the same name: look before writing or cleaning up. */
  sameNameApproved: boolean;
  message: string;
};

const nameKey = (name: string) => name.toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();

const STEP_ORDER: Record<FollowUpStep, number> = { finance: 0, documents: 1, trade: 2 };

export type FollowUpSource = {
  uid: string;
  user: Json;
  finance: Json;
  contacts: FollowUpContact[];
  /** Last contact about prices, kept by the price list. */
  priceContactAtMs: number | null;
};

/** Everybody who is stuck: due first, closest to working first, then the longest without contact. */
export function buildFollowUpList(sources: FollowUpSource[], nowMs: number): FollowUpRow[] {
  const approvedNames = new Map<string, string[]>();
  for (const { uid, user } of sources) {
    if (!isProviderApproved(user)) continue;
    const key = nameKey(displayNameOf(user));
    approvedNames.set(key, [...(approvedNames.get(key) ?? []), uid]);
  }
  const rows: FollowUpRow[] = [];
  for (const { uid, user, finance, contacts, priceContactAtMs } of sources) {
    if (user.outreachOptOut === true) continue;
    const need = followUpNeed(user, finance);
    if (!need) continue;
    const name = displayNameOf(user);
    const createdAtMs = millisOf(user.createdAt) ?? 0;
    const calls = ((user.outreachCalls as Json[] | undefined) ?? [])
      .filter((c) => c.outcome !== 'not_placed')
      .map((c) => millisOf(c.at));
    const automaticAt = [
      ...calls,
      millisOf(user.lastOnboardingReminderAt),
      millisOf(user.documentNudgeSmsAt),
      priceContactAtMs,
    ].filter((at): at is number => at != null);
    const nextDay = nextContactDay({ createdAtMs, need, contacts, automaticAt });
    const last = [...contacts].sort((a, b) => b.at - a.at)[0];
    rows.push({
      providerId: uid,
      name,
      phone: normalizePhoneE164(user.phoneNumberE164 ?? user.phoneNumber) ?? '',
      email: String(user.email ?? ''),
      city: canonicalProvince(user.serviceCity) ?? canonicalProvince(user.city) ?? '',
      step: need.step,
      missing: need.missing,
      rejected: need.rejected,
      createdAtMs,
      contactCount: contacts.length,
      lastContactAtMs: last?.at ?? null,
      lastResult: last?.result ?? null,
      due: nextDay <= istanbulDay(nowMs),
      nextContactAtMs: nextDay * DAY_MS - ISTANBUL_OFFSET_MS,
      unreachable: isUnreachable(contacts, nowMs),
      sameNameApproved: (approvedNames.get(nameKey(name)) ?? []).some((other) => other !== uid),
      message: followUpMessage(name, need),
    });
  }
  return rows.sort(
    (a, b) =>
      Number(b.due) - Number(a.due) ||
      (a.due ? 0 : a.nextContactAtMs - b.nextContactAtMs) ||
      STEP_ORDER[a.step] - STEP_ORDER[b.step] ||
      (a.lastContactAtMs ?? 0) - (b.lastContactAtMs ?? 0) ||
      b.createdAtMs - a.createdAtMs,
  );
}

export function readContacts(raw: unknown): FollowUpContact[] {
  return ((raw as Json[] | undefined) ?? []).map((c) => ({
    at: millisOf(c.at) ?? 0,
    result: c.result as FollowUpResult,
    step: c.step as FollowUpStep,
  }));
}

// ---------------------------------------------------------------- I/O below

async function staffOf(request: CallableRequest<Json>) {
  const staff = await loadStaffContext(request);
  assertStaffPermission(staff, 'providers.review');
  return staff;
}

export async function listUstaFollowUpsHandler(request: CallableRequest<Json>) {
  await staffOf(request);
  const [users, finance, followUps, priceStats, staff] = await Promise.all([
    allDocs(db().collection('users').where('userType', '==', 'provider')),
    db().collection('providerFinancePrivate').get(),
    db().collection('ustaFollowUps').get(),
    db().collection(PRICE_STATS).get(),
    db().collection('staff').get(),
  ]);
  const byId = (snap: FirebaseFirestore.QuerySnapshot) => new Map(snap.docs.map((d) => [d.id, d.data() as Json]));
  const financeById = byId(finance);
  const followUpById = byId(followUps);
  const priceById = byId(priceStats);
  const staffIds = new Set(staff.docs.map((d) => d.id));
  const sources = users
    .filter((d) => !staffIds.has(d.id))
    .map((d) => ({
      uid: d.id,
      user: d.data() as Json,
      finance: financeById.get(d.id) ?? {},
      contacts: readContacts(followUpById.get(d.id)?.contacts),
      priceContactAtMs: millisOf(priceById.get(d.id)?.contactedAt),
    }));
  return { ustas: buildFollowUpList(sources, Date.now()) };
}

/** Notes one contact staff made themselves. */
export async function recordUstaFollowUpHandler(request: CallableRequest<Json>) {
  const staff = await staffOf(request);
  const providerId = String(request.data?.providerId ?? '').trim();
  const result = FOLLOW_UP_RESULTS.find((r) => r === request.data?.result);
  if (!providerId || providerId.includes('/') || !result) {
    throw new HttpsError('invalid-argument', 'Usta ve sonuç gerekli.');
  }
  const userRef = db().collection('users').doc(providerId);
  const followUpRef = db().collection('ustaFollowUps').doc(providerId);
  const financeRef = db().collection('providerFinancePrivate').doc(providerId);
  const now = new Date();
  await db().runTransaction(async (tx) => {
    const user = (await tx.get(userRef)).data() as Json | undefined;
    const need = user ? followUpNeed(user, ((await tx.get(financeRef)).data() ?? {}) as Json) : null;
    if (!need) throw new HttpsError('failed-precondition', 'Bu ustanın eksiği kalmamış. Listeyi yenileyin.');
    tx.set(
      followUpRef,
      {
        providerId,
        contacts: adminFieldValue().arrayUnion({ at: now, result, step: need.step, staffId: staff.uid }),
        updatedAt: now,
      },
      { merge: true },
    );
    // Approved ustas may be on the price list too: it pauses after a contact.
    if (need.step === 'finance') {
      tx.set(db().collection(PRICE_STATS).doc(providerId), { contactedAt: now, contactedBy: staff.uid }, { merge: true });
    }
    // The onboarding cron reads `staffContactAt`, so Elif does not ring the same day.
    tx.update(userRef, {
      staffContactAt: now,
      ...(result === 'stop' ? { outreachOptOut: true, outreachOptOutAt: now, outreachOptOutBy: staff.uid } : {}),
    });
  });
  console.log('USTA_FOLLOW_UP_RECORDED', { providerId, result });
  return { ok: true };
}

export const listUstaFollowUps = onCall({ enforceAppCheck: true }, listUstaFollowUpsHandler);
export const recordUstaFollowUp = onCall({ enforceAppCheck: true }, recordUstaFollowUpHandler);
