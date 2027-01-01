/**
 * How often ustas' fixed prices were shown, which searches found none, and when
 * the team last spoke to an usta about prices. Server only (no firestore.rules
 * match). An usta is told only their own numbers, never another usta's price
 * (owner decision 30 Dec 2026). No viewer is stored, only counts.
 */
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { timeMs } from './fixed_price_core';

type Json = Record<string, unknown>;

/** {uid}: `days` ("2027-01-31" -> times shown), `contactedAt`, `contactedBy`. */
export const PRICE_STATS = 'providerFixedPriceStats';
/** One job in one district that nobody has priced: `count`, `lastAt`. */
export const PRICE_GAPS = 'fixedPriceGaps';
export const STATS_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const dayKey = (ms: number): string => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });

/** Times shown in the last STATS_DAYS days, today included. */
export function seenInWindow(days: unknown, nowMs: number): number {
  const first = dayKey(nowMs - (STATS_DAYS - 1) * DAY_MS);
  return Object.entries((days ?? {}) as Json).reduce(
    (sum, [day, count]) => (day >= first && typeof count === 'number' ? sum + count : sum),
    0,
  );
}

/** Counting must never cost the customer the answer, so a failure is only logged. */
export async function recordPriceSearch(search: {
  jobId: string;
  city: string;
  district: string;
  providerIds: readonly string[];
}): Promise<void> {
  const { jobId, city, district, providerIds } = search;
  const { increment, serverTimestamp } = adminFieldValue();
  const db = adminFirestore();
  const writes = providerIds.length > 0
    ? providerIds.map((id) =>
        db.collection(PRICE_STATS).doc(id).set({ days: { [dayKey(Date.now())]: increment(1) } }, { merge: true }))
    : [db.collection(PRICE_GAPS).doc(`${jobId}|${city}|${district}`).set(
        { jobId, city, district, count: increment(1), lastAt: serverTimestamp() },
        { merge: true },
      )];
  for (const result of await Promise.allSettled(writes)) {
    if (result.status === 'rejected') console.error('FIXED_PRICE_STATS_FAILED', { error: String(result.reason) });
  }
}

/** Orders at a fixed price made in the last STATS_DAYS days, per usta. */
export function countOrders(orders: readonly Json[], nowMs: number): Map<string, number> {
  const counts = new Map<string, number>();
  for (const order of orders) {
    if (order.isTestData === true || (timeMs(order.createdAt) ?? 0) < nowMs - STATS_DAYS * DAY_MS) continue;
    const id = String(order.providerId);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}
