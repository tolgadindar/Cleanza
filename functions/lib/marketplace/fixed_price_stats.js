"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STATS_DAYS = exports.PRICE_GAPS = exports.PRICE_STATS = void 0;
exports.seenInWindow = seenInWindow;
exports.recordPriceSearch = recordPriceSearch;
exports.countOrders = countOrders;
/**
 * How often ustas' fixed prices were shown, which searches found none, and when
 * the team last spoke to an usta about prices. Server only (no firestore.rules
 * match). An usta is told only their own numbers, never another usta's price
 * (owner decision 30 Dec 2026). No viewer is stored, only counts.
 */
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const fixed_price_core_1 = require("./fixed_price_core");
/** {uid}: `days` ("2027-01-31" -> times shown), `contactedAt`, `contactedBy`. */
exports.PRICE_STATS = 'providerFixedPriceStats';
/** One job in one district that nobody has priced: `count`, `lastAt`. */
exports.PRICE_GAPS = 'fixedPriceGaps';
exports.STATS_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const dayKey = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
/** Times shown in the last STATS_DAYS days, today included. */
function seenInWindow(days, nowMs) {
    const first = dayKey(nowMs - (exports.STATS_DAYS - 1) * DAY_MS);
    return Object.entries((days ?? {})).reduce((sum, [day, count]) => (day >= first && typeof count === 'number' ? sum + count : sum), 0);
}
/** Counting must never cost the customer the answer, so a failure is only logged. */
async function recordPriceSearch(search) {
    const { jobId, city, district, providerIds } = search;
    const { increment, serverTimestamp } = (0, admin_sdk_1.adminFieldValue)();
    const db = (0, admin_sdk_1.adminFirestore)();
    const writes = providerIds.length > 0
        ? providerIds.map((id) => db.collection(exports.PRICE_STATS).doc(id).set({ days: { [dayKey(Date.now())]: increment(1) } }, { merge: true }))
        : [db.collection(exports.PRICE_GAPS).doc(`${jobId}|${city}|${district}`).set({ jobId, city, district, count: increment(1), lastAt: serverTimestamp() }, { merge: true })];
    for (const result of await Promise.allSettled(writes)) {
        if (result.status === 'rejected')
            console.error('FIXED_PRICE_STATS_FAILED', { error: String(result.reason) });
    }
}
/** Orders at a fixed price made in the last STATS_DAYS days, per usta. */
function countOrders(orders, nowMs) {
    const counts = new Map();
    for (const order of orders) {
        if (order.isTestData === true || ((0, fixed_price_core_1.timeMs)(order.createdAt) ?? 0) < nowMs - exports.STATS_DAYS * DAY_MS)
            continue;
        const id = String(order.providerId);
        counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
}
