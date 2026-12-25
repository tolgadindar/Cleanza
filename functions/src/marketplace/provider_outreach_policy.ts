/**
 * Polite-calling rules for ustas — the ONE place that decides whether Elif may
 * call an usta now. Used by the 5-minute onboarding cron
 * (provider_onboarding_nurture.ts) and the office endpoint
 * providerOutreachAutomation (provider_outreach.ts). Pure: no I/O.
 *
 * Owner request 2026-12-10 ("ustaları darlamadan aramalar yapsın"), first call
 * changed by the owner 2026-12-24:
 *   - Monday-Saturday 10:00-18:30 Istanbul, never on Sunday
 *   - Elif is the backup caller: the first call of an application waits until the
 *     owner has had 60 minutes of 09:00-19:00 time (lead_head_start.ts). This
 *     replaces "call every new usta at once"
 *   - an application the owner marked as called gets no automated application call
 *   - at most 1 call per usta per day; the one exception is the application day,
 *     when an unanswered first call gets 1 retry at least 3 hours later
 *   - missing documents: at most 4 calls (application, +3 h, next business day,
 *     3 business days later), then a human takes over
 *   - "don't call me" is permanent; test accounts are never called
 *   - product call: approved, no listing, product trade, at most 1 in 14 days
 */
import { elifNotBefore } from './lead_head_start';

export const OUTREACH_REASONS = ['belge_eksik', 'urun_ekle', 'geri_arama'] as const;
export type OutreachReason = (typeof OUTREACH_REASONS)[number];

/** `not_placed` = we tried but no call went out. */
export type CallOutcome = 'reached' | 'hung_up' | 'busy' | 'no_answer' | 'unreadable' | 'not_placed';

export type OutreachCall = {
  at: number;
  /** `manual` = started by staff from the CRM. */
  reason: OutreachReason | 'manual';
  conversationId: string | null;
  /** null = result not read yet. */
  outcome: CallOutcome | null;
};

export type OutreachFacts = {
  nowMs: number;
  createdAtMs: number | null;
  isTestAccount: boolean;
  optedOut: boolean;
  /** Staff marked this person's application as called in the CRM. */
  calledByStaff?: boolean;
  hasPhone: boolean;
  isApproved: boolean;
  isBlocked: boolean;
  /** Category/city interview or a required document is still missing. */
  onboardingIncomplete: boolean;
  hasProductTrade: boolean;
  listingCount: number;
  productScriptApproved: boolean;
  calls: OutreachCall[];
};

export type OutreachDecision =
  /** `firstCall`: the application's first call; it takes the one-per-phone claim. */
  | { call: true; reason: 'allowed'; firstCall?: true }
  | { call: false; reason: string; needsHuman?: boolean };

const HOUR_MS = 3600_000;
const DAY_MS = 24 * HOUR_MS;
const ISTANBUL_OFFSET_MS = 3 * HOUR_MS; // Türkiye: UTC+3 all year
const WINDOW_START_MINUTE = 10 * 60;
const WINDOW_END_MINUTE = 18 * 60 + 30;
export const MAX_ONBOARDING_CALLS = 4;
const MAX_LATER_DAY_CALLS = 2;
export const SAME_DAY_RETRY_AFTER_MS = 3 * HOUR_MS;
export const PRODUCT_CALL_EVERY_MS = 14 * DAY_MS;
export const ONBOARDING_MAX_AGE_MS = 30 * DAY_MS;
/** A call this fresh may still be ringing or being transcribed. */
export const RESULT_PENDING_MS = 15 * 60_000;

function istanbul(ms: number): { day: number; weekday: number; minute: number } {
  const d = new Date(ms + ISTANBUL_OFFSET_MS);
  return {
    day: Math.floor((ms + ISTANBUL_OFFSET_MS) / DAY_MS),
    weekday: d.getUTCDay(),
    minute: d.getUTCHours() * 60 + d.getUTCMinutes(),
  };
}

/** Day number 0 (1970-01-01) was a Thursday. */
const isSunday = (day: number) => (day + 4) % 7 === 0;

export function isWithinOutreachWindow(nowMs: number): boolean {
  const { weekday, minute } = istanbul(nowMs);
  return weekday !== 0 && minute >= WINDOW_START_MINUTE && minute < WINDOW_END_MINUTE;
}

/** Business days (Mon-Sat) that started after `fromMs`'s day, up to and including `toMs`'s day. */
export function businessDaysBetween(fromMs: number, toMs: number): number {
  let count = 0;
  for (let day = istanbul(fromMs).day + 1; day <= istanbul(toMs).day && count < 30; day += 1) {
    if (!isSunday(day)) count += 1;
  }
  return count;
}

/** The first day an usta who applied at `createdAtMs` could have been called. */
function applicationCallDay(createdAtMs: number): number {
  const { day, minute } = istanbul(elifNotBefore(createdAtMs));
  let first = minute < WINDOW_END_MINUTE ? day : day + 1;
  while (isSunday(first)) first += 1;
  return first;
}

const skip = (reason: string, needsHuman = false): OutreachDecision =>
  needsHuman ? { call: false, reason, needsHuman } : { call: false, reason };

export function decideOutreach(reason: OutreachReason, f: OutreachFacts): OutreachDecision {
  if (f.isTestAccount) return skip('test_account');
  if (f.optedOut) return skip('opted_out');
  if (f.isBlocked) return skip('account_blocked');
  if (!f.hasPhone) return skip('no_phone');

  if (reason === 'urun_ekle') {
    if (!f.productScriptApproved) return skip('script_not_approved');
    if (!f.isApproved) return skip('not_approved');
    if (f.listingCount > 0) return skip('has_listing');
    if (!f.hasProductTrade) return skip('no_product_trade');
  } else {
    // A call-back to an approved usta has no approved script yet.
    if (reason === 'geri_arama' && (f.isApproved || !f.onboardingIncomplete)) return skip('script_not_approved');
    if (f.calledByStaff) return skip('called_by_staff');
    if (f.isApproved) return skip('already_approved');
    if (!f.onboardingIncomplete) return skip('documents_complete');
    if (f.createdAtMs == null || f.nowMs - f.createdAtMs > ONBOARDING_MAX_AGE_MS) return skip('too_old');
  }

  const calls = [...f.calls].sort((a, b) => a.at - b.at);
  const placed = calls.filter((c) => c.outcome !== 'not_placed');
  if (placed.some((c) => c.outcome === null && f.nowMs - c.at < RESULT_PENDING_MS)) return skip('result_pending');
  // Without results we cannot know whether they asked us to stop.
  if (placed.some((c) => c.outcome === 'unreadable')) return skip('results_unreadable', true);

  const today = istanbul(f.nowMs).day;
  const callsToday = calls.filter((c) => istanbul(c.at).day === today);
  let sameDayRetry = false;
  if (callsToday.length > 0) {
    const first = placed[0];
    sameDayRetry =
      reason === 'belge_eksik' &&
      callsToday.length === 1 &&
      placed.length === 1 &&
      callsToday[0] === first &&
      f.createdAtMs != null &&
      today === applicationCallDay(f.createdAtMs) &&
      first.outcome !== 'reached';
    if (!sameDayRetry) return skip('daily_limit');
    if (f.nowMs - first.at < SAME_DAY_RETRY_AFTER_MS) return skip('too_soon');
  }

  if (reason === 'urun_ekle') {
    if (placed.some((c) => c.reason === 'urun_ekle' && f.nowMs - c.at < PRODUCT_CALL_EVERY_MS)) {
      return skip('recently_called');
    }
  } else {
    const onboarding = placed.filter((c) => c.reason !== 'urun_ekle');
    if (onboarding.length >= MAX_ONBOARDING_CALLS) return skip('max_calls', true);
    if (reason === 'belge_eksik' && onboarding.length > 0 && !sameDayRetry) {
      const firstDay = istanbul(onboarding[0].at).day;
      const laterDays = onboarding.filter((c) => istanbul(c.at).day > firstDay).length;
      if (laterDays >= MAX_LATER_DAY_CALLS) return skip('max_calls', true);
      const last = onboarding[onboarding.length - 1];
      // After a real conversation, give them 3 business days before reminding.
      const wait = laterDays === 0 && last.outcome !== 'reached' ? 1 : 3;
      if (businessDaysBetween(last.at, f.nowMs) < wait) return skip('too_soon');
    }
  }

  if (!isWithinOutreachWindow(f.nowMs)) return skip('outside_hours');
  if (reason === 'urun_ekle' || calls.length > 0) return { call: true, reason: 'allowed' };
  if (f.createdAtMs != null && f.nowMs < elifNotBefore(f.createdAtMs)) return skip('owner_head_start');
  return reason === 'belge_eksik'
    ? { call: true, reason: 'allowed', firstCall: true }
    : { call: true, reason: 'allowed' };
}

const DO_NOT_CALL_PATTERNS = [
  // "aramayın" / "aramayınız", not "aramanızı" or "aramayı bekliyorum".
  /aramay[ıi]n([ıi]z)?(?!\p{L})/u,
  /(beni|bir daha|bidaha) arama(?!\p{L})/u,
  /ilgilenmiyor(um|uz)/u,
  /aranmak istemiyor/u,
  /aramanızı istemiyor/u,
  /rahatsız etmeyin/u,
  /numaramı silin/u,
];

/** Did the usta ask us to stop calling? Looks only at what THEY said. */
export function saysDoNotCall(userLines: string[]): boolean {
  return userLines
    .map((line) => line.toLocaleLowerCase('tr-TR'))
    .some((line) => DO_NOT_CALL_PATTERNS.some((p) => p.test(line)));
}
