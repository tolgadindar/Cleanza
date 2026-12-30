/**
 * The sales caller's work list for seller-firm prospects (owner, 2026-12-12:
 * "Olumlu olanlara ablam geri dönüş yapacak ve onlara sistemi anlatacak").
 *
 * Elif's opening call fills `seller_prospects` (seller_prospect_outreach.ts).
 * A person then works the firms from CRM > Satıcı Adayları, in this order:
 *   hot     Elif's "yes, call me" (and older SMS yeses, landlines that said yes)
 *   recall  a time the firm gave (or a link follow-up), now due
 *   warm    Elif could not get through, the firm hung up mid-pitch, or our
 *           own earlier call went unanswered
 *   cold    not called yet
 * A firm that said no, "don't call", or is not a seller never appears. A firm
 * is touched at most twice a day (Elif included) and never twice within two
 * hours; after four unanswered tries in all it is closed.
 *
 * Staff record one outcome per call. "Link" sends the approved SMS once, to a
 * mobile number, within SMS hours: the firm's listed number when that is a
 * mobile, or the mobile the firm gave on the call (`linkPhone`; four in five
 * listed numbers are landlines). Both callables need `seller_prospects.work`.
 */
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';
import { isValidTurkishMobileE164 } from '../identity/phone_verification_core';
import { findAccount } from '../identity/provider_form_account';
import { NOTIFICATION_SMS_SECRETS } from '../notifications/notification_secrets';
import { sendSmsNotification } from '../notifications/sms_provider';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { isWithinSmsHours } from './provider_document_nudge';
import {
  dayKeyOf,
  prospectPhone,
  SELLER_PROSPECT_CATEGORIES,
  SELLER_PROSPECT_TEXTS,
  SELLER_PROSPECTS_COLLECTION,
  smsText,
} from './seller_prospect_outreach';

const db = () => adminFirestore();
type Json = Record<string, unknown>;

export type QueueBucket = 'hot' | 'recall' | 'warm' | 'cold';

export const STAFF_OUTCOMES = ['no_answer', 'recall', 'interested_link', 'declined', 'do_not_call', 'not_suitable'] as const;
export type StaffOutcome = (typeof STAFF_OUTCOMES)[number];

export const DECLINE_REASONS = ['kategori_yok', 'komisyon', 'ilgisiz', 'guven', 'diger'] as const;
export const NOT_SUITABLE_REASONS = ['servis', 'yanlis_numara', 'sahis', 'kapanmis', 'diger'] as const;

/** Unanswered tries in all (Elif's and ours) before a firm is closed. */
export const MAX_TOTAL_TRIES = 4;
const MIN_GAP_MS = 2 * 3600_000;
const MAX_TOUCHES_PER_DAY = 2;
/** After a link: look again in two days whether they applied. */
const LINK_FOLLOW_UP_MS = 2 * 24 * 3600_000;
const RECALL_EARLY_MS = 15 * 60_000;
const QUEUE_LIMIT_PER_BUCKET = 40;

const text = (value: unknown) => String(value ?? '').trim();
const plain = (value: unknown, max: number) =>
  text(value)
    .replace(/[\u0000-\u001f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

function millisOf(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  const t = value as { toMillis?: () => number } | null | undefined;
  return t && typeof t.toMillis === 'function' ? t.toMillis() : 0;
}

/** Every time someone rang the firm: Elif's calls and ours. */
export function touchTimes(prospect: Json): number[] {
  const ai = ((prospect.calls as Json[] | undefined) ?? []).map((c) => millisOf(c.at));
  const human = ((prospect.humanCalls as Json[] | undefined) ?? []).map((c) => millisOf(c.at));
  return [...ai, ...human].filter((t) => t > 0).sort((a, b) => a - b);
}

/** Unanswered tries so far, Elif's and ours. */
export function unansweredTries(prospect: Json): number {
  const ai = ((prospect.calls as Json[] | undefined) ?? []).filter((c) => text(c.outcome) === 'not_reached').length;
  const human = ((prospect.humanCalls as Json[] | undefined) ?? []).filter((c) => text(c.outcome) === 'no_answer').length;
  return ai + human;
}

const HOT_STATES = new Set(['callback', 'consent', 'consent_no_mobile', 'sms_sent', 'sms_failed']);
const WARM_STATES = new Set(['retry', 'unreachable', 'reached', 'human_no_answer']);

/** Where the firm sits in the work list now, or null when it is not to be called now. */
export function queueBucketOf(prospect: Json, nowMs: number): QueueBucket | null {
  if (prospect.isTestData === true) return null;
  const state = text(prospect.state);
  const touches = touchTimes(prospect);
  const last = touches[touches.length - 1] ?? 0;
  const today = dayKeyOf(nowMs);
  const todayTouches = touches.filter((t) => dayKeyOf(t) === today).length;
  if (state === 'recall' || state === 'link_sent') {
    const due = millisOf(prospect.recallAt);
    return due > 0 && due - RECALL_EARLY_MS <= nowMs ? 'recall' : null;
  }
  // The day's limits apply to everything below.
  if (todayTouches >= MAX_TOUCHES_PER_DAY || (last > 0 && nowMs - last < MIN_GAP_MS)) return null;
  if (HOT_STATES.has(state)) return 'hot';
  if (WARM_STATES.has(state)) return unansweredTries(prospect) >= MAX_TOTAL_TRIES ? null : 'warm';
  if (state === 'new') return 'cold';
  return null;
}

export type OutcomeInput = {
  outcome: StaffOutcome;
  recallAtMs: number;
  reason: string;
  note: string;
  /** The mobile the firm gave on the call for the link SMS, E.164; '' when none. */
  linkPhone: string;
};

/** A mobile typed by the caller ("0532 123 45 67", "+90532..."), as E.164; '' when it is not one. */
export function linkPhoneOf(raw: unknown): string {
  const phone = prospectPhone(raw);
  return phone && isValidTurkishMobileE164(phone) ? phone : '';
}

export function parseOutcomeInput(data: unknown, nowMs: number): OutcomeInput {
  const d = (data ?? {}) as Json;
  const outcome = text(d.outcome) as StaffOutcome;
  if (!STAFF_OUTCOMES.includes(outcome)) throw new HttpsError('invalid-argument', 'Geçersiz sonuç.');
  const recallAtMs = Number(d.recallAtMs) || 0;
  if (outcome === 'recall' && (recallAtMs < nowMs - 60_000 || recallAtMs > nowMs + 60 * 24 * 3600_000)) {
    throw new HttpsError('invalid-argument', 'Tekrar arama zamanı geçersiz.');
  }
  const reason = text(d.reason);
  if (outcome === 'declined' && !(DECLINE_REASONS as readonly string[]).includes(reason)) {
    throw new HttpsError('invalid-argument', 'Neden seçin.');
  }
  if (outcome === 'not_suitable' && !(NOT_SUITABLE_REASONS as readonly string[]).includes(reason)) {
    throw new HttpsError('invalid-argument', 'Neden seçin.');
  }
  const typedLinkPhone = outcome === 'interested_link' ? text(d.linkPhone) : '';
  const linkPhone = linkPhoneOf(typedLinkPhone);
  if (typedLinkPhone && !linkPhone) {
    throw new HttpsError('invalid-argument', 'Cep numarası geçersiz. 05 ile başlayan 11 haneli numarayı yazın.');
  }
  return { outcome, recallAtMs: outcome === 'recall' ? recallAtMs : 0, reason, note: plain(d.note, 500), linkPhone };
}

/** The firm's next state after a person's call. */
export function nextStateAfter(prospect: Json, input: OutcomeInput, nowMs: number): { state: string; recallAtMs: number } {
  switch (input.outcome) {
    case 'no_answer': {
      const tries = unansweredTries(prospect) + 1;
      // A hot firm stays hot until the tries run out.
      if (HOT_STATES.has(text(prospect.state)) && tries < MAX_TOTAL_TRIES) return { state: text(prospect.state), recallAtMs: 0 };
      return { state: tries >= MAX_TOTAL_TRIES ? 'closed_unreachable' : 'human_no_answer', recallAtMs: 0 };
    }
    case 'recall':
      return { state: 'recall', recallAtMs: input.recallAtMs };
    case 'interested_link':
      return { state: 'link_sent', recallAtMs: nowMs + LINK_FOLLOW_UP_MS };
    case 'declined':
      return { state: 'declined', recallAtMs: 0 };
    case 'do_not_call':
      return { state: 'opted_out', recallAtMs: 0 };
    case 'not_suitable':
      return { state: 'not_suitable', recallAtMs: 0 };
  }
}

/** What the screen shows for one firm. The phone is shown: the caller dials it. */
function rowOf(id: string, p: Json, bucket: QueueBucket) {
  const calls = (p.calls as Json[] | undefined) ?? [];
  const human = (p.humanCalls as Json[] | undefined) ?? [];
  const callback = (p.callback as Json | undefined) ?? {};
  const lastHuman = human[human.length - 1];
  return {
    id,
    bucket,
    name: text(p.name),
    category: text(p.category),
    categoryLabel: SELLER_PROSPECT_CATEGORIES[text(p.category)] ?? text(p.category),
    province: text(p.province),
    district: text(p.district),
    usedGoods: p.usedGoods === true,
    phone: text(p.phone),
    mobile: p.mobile === true,
    web: text(p.web),
    source: text(p.source),
    note: text(p.note),
    linkPhone: text(p.linkPhone),
    state: text(p.state),
    contactName: text(callback.contactName),
    callbackWhen: text(callback.when),
    recallAtMs: millisOf(p.recallAt),
    aiCalls: calls.length,
    humanCalls: human.length,
    lastAiCaseId: text(calls[calls.length - 1]?.caseId),
    lastHumanOutcome: text(lastHuman?.outcome),
    lastHumanNote: text(lastHuman?.note),
    lastTouchMs: touchTimes(p).slice(-1)[0] ?? 0,
  };
}

const BUCKET_ORDER: QueueBucket[] = ['hot', 'recall', 'warm', 'cold'];

const humanOutcomes = (p: Json) => ((p.humanCalls as Json[] | undefined) ?? []).map((c) => text(c.outcome));
/** Elif's yes (either script) or a person's "interested": the firm was hot at some point. */
export const everHot = (p: Json) =>
  HOT_STATES.has(text(p.state)) || !!p.callback || !!p.smsConsent || humanOutcomes(p).includes('interested_link');
export const everLinked = (p: Json) =>
  ['link_sent', 'applied'].includes(text(p.state)) || humanOutcomes(p).includes('interested_link');

/** The numbers a firm may apply with: the listed one, the mobile it gave, and the one the SMS went to. */
export function applicationPhones(p: Json): string[] {
  const smsTo = text((p.sms as Json | undefined)?.toPhone);
  return [...new Set([text(p.phone), text(p.linkPhone), smsTo].filter(Boolean))];
}

async function hasAccount(p: Json): Promise<boolean> {
  for (const phone of applicationPhones(p)) {
    if (await findAccount(phone)) return true;
  }
  return false;
}

/** A firm we sent the link to that now has an account: it applied. */
async function markApplied(docs: { id: string; data: Json }[], nowMs: number): Promise<number> {
  let n = 0;
  for (const d of docs) {
    if (text(d.data.state) !== 'link_sent' || !(await hasAccount(d.data))) continue;
    await db()
      .collection(SELLER_PROSPECTS_COLLECTION)
      .doc(d.id)
      .set({ state: 'applied', appliedAt: new Date(nowMs), updatedAt: new Date(nowMs) }, { merge: true });
    d.data.state = 'applied';
    n += 1;
  }
  return n;
}

export async function buildSellerQueue(nowMs: number) {
  const snap = await db().collection(SELLER_PROSPECTS_COLLECTION).limit(3000).get();
  const docs = snap.docs.map((d) => ({ id: d.id, data: d.data() as Json }));
  await markApplied(docs, nowMs);
  const buckets: Record<QueueBucket, ReturnType<typeof rowOf>[]> = { hot: [], recall: [], warm: [], cold: [] };
  const states: Record<string, number> = {};
  let upcomingRecalls = 0;
  let humanCallsToday = 0;
  const today = dayKeyOf(nowMs);
  for (const d of docs) {
    const state = text(d.data.state);
    states[state] = (states[state] ?? 0) + 1;
    for (const c of (d.data.humanCalls as Json[] | undefined) ?? []) if (dayKeyOf(millisOf(c.at)) === today) humanCallsToday += 1;
    const bucket = queueBucketOf(d.data, nowMs);
    if (bucket) buckets[bucket].push(rowOf(d.id, d.data, bucket));
    else if ((state === 'recall' || state === 'link_sent') && millisOf(d.data.recallAt) > nowMs) upcomingRecalls += 1;
  }
  buckets.hot.sort((a, b) => a.lastTouchMs - b.lastTouchMs);
  buckets.recall.sort((a, b) => a.recallAtMs - b.recallAtMs);
  buckets.warm.sort((a, b) => a.lastTouchMs - b.lastTouchMs);
  buckets.cold.sort((a, b) => a.category.localeCompare(b.category));
  const count = (...keys: string[]) => keys.reduce((sum, k) => sum + (states[k] ?? 0), 0);
  return {
    rows: BUCKET_ORDER.flatMap((b) => buckets[b].slice(0, QUEUE_LIMIT_PER_BUCKET)),
    totals: Object.fromEntries(BUCKET_ORDER.map((b) => [b, buckets[b].length])) as Record<QueueBucket, number>,
    upcomingRecalls,
    humanCallsToday,
    funnel: {
      found: docs.length,
      aiCalled: docs.filter((d) => ((d.data.calls as Json[] | undefined) ?? []).length > 0).length,
      // Cumulative: a hot firm that later got the link (or said no) still counts as having been hot.
      hot: docs.filter((d) => everHot(d.data)).length,
      linkSent: docs.filter((d) => everLinked(d.data)).length,
      applied: count('applied'),
      closed: count('opted_out', 'declined', 'not_suitable', 'wrong_number', 'closed_unreachable', 'known'),
    },
  };
}

export const listSellerProspectQueue = onCall({ region: 'us-central1', enforceAppCheck: true }, async (request) => {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'seller_prospects.work');
  return { ok: true, ...(await buildSellerQueue(Date.now())) };
});

/** Where the link SMS goes: the mobile the firm just gave, else the one it gave before, else its listed mobile. */
export function smsTargetOf(prospect: Json, input: Pick<OutcomeInput, 'linkPhone'>): string {
  if (input.linkPhone) return input.linkPhone;
  const earlier = linkPhoneOf(prospect.linkPhone);
  if (earlier) return earlier;
  return prospect.mobile === true ? text(prospect.phone) : '';
}

export async function recordOutcome(staffId: string, prospectId: string, data: unknown, nowMs: number) {
  const input = parseOutcomeInput(data, nowMs);
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(prospectId)) throw new HttpsError('invalid-argument', 'Geçersiz firma.');
  const ref = db().collection(SELLER_PROSPECTS_COLLECTION).doc(prospectId);
  const result = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'Firma bulunamadı.');
    const p = (snap.data() ?? {}) as Json;
    if (text(p.state) === 'calling') {
      throw new HttpsError('failed-precondition', 'Elif şu anda bu firmayı arıyor, biraz sonra tekrar deneyin.');
    }
    if (['opted_out', 'wrong_number'].includes(text(p.state))) {
      throw new HttpsError('failed-precondition', 'Bu firma aranmak istemiyor.');
    }
    const next = nextStateAfter(p, input, nowMs);
    const entry = { at: new Date(nowMs), staffId, outcome: input.outcome, reason: input.reason, note: input.note };
    const smsAlready = !!(p.sms as Json | undefined)?.claimedAt;
    const smsPhone = smsTargetOf(p, input);
    const sendSms = input.outcome === 'interested_link' && !!smsPhone && !smsAlready && isWithinSmsHours(nowMs);
    tx.set(
      ref,
      {
        state: next.state,
        recallAt: next.recallAtMs ? new Date(next.recallAtMs) : null,
        humanCalls: [...((p.humanCalls as Json[] | undefined) ?? []), entry],
        ...(input.outcome === 'do_not_call' ? { optOut: { at: new Date(nowMs), by: staffId } } : {}),
        ...(input.outcome === 'declined' || input.outcome === 'not_suitable' ? { closedReason: input.reason } : {}),
        ...(input.linkPhone ? { linkPhone: input.linkPhone } : {}),
        ...(sendSms ? { sms: { claimedAt: new Date(nowMs), by: staffId, toPhone: smsPhone } } : {}),
        updatedAt: new Date(nowMs),
      },
      { merge: true },
    );
    return { state: next.state, smsPhone, sendSms, smsAlready };
  });
  let sms = 'not_requested';
  if (input.outcome === 'interested_link') {
    if (result.sendSms) {
      const sent = await sendSmsNotification({ toPhone: result.smsPhone, message: smsText(SELLER_PROSPECT_TEXTS) });
      sms = sent.status === 'sent' ? 'sent' : 'failed';
      await ref.set({ sms: { status: sms } }, { merge: true });
    } else {
      sms = result.smsAlready ? 'already_sent' : !result.smsPhone ? 'landline' : 'outside_hours';
    }
  }
  console.log('SELLER_PROSPECT_STAFF_OUTCOME', { prospectId, outcome: input.outcome, state: result.state, sms });
  return { ok: true, state: result.state, sms };
}

export const recordSellerProspectOutcome = onCall(
  { region: 'us-central1', enforceAppCheck: true, secrets: [...NOTIFICATION_SMS_SECRETS] },
  async (request) => {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'seller_prospects.work');
    const data = (request.data ?? {}) as Json;
    return recordOutcome(ctx.uid, text(data.prospectId), data, Date.now());
  },
);
