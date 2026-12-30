"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.markLeaderboardRebateSettled = exports.markLeaderboardRewardPaid = exports.listPendingLeaderboardRewards = exports.settleLeaderboardRebatesCron = exports.applyLeaderboardRewardsCron = exports.getProviderLeaderboard = exports.providerLeaderboardCron = void 0;
exports.getProviderLeaderboardHandler = getProviderLeaderboardHandler;
exports.listPendingLeaderboardRewardsHandler = listPendingLeaderboardRewardsHandler;
exports.markLeaderboardRewardPaidHandler = markLeaderboardRewardPaidHandler;
exports.markLeaderboardRebateSettledHandler = markLeaderboardRebateSettledHandler;
/**
 * Cleanza Ligi — provider competition leaderboard (weekly/monthly/yearly/
 * all-time), ranked by completedJobs * avgRating within the period, computed
 * from paid-out jobs (paymentStage == 'released') and their reviews.
 *
 * Rewards are a rebate credited AFTER the fact, never a live discount on
 * calculateCleanzaPricing — that formula is a documented invariant
 * (CLEANZA_PRICING_ARCHITECTURE §2/§22.27-31: commission never varies by
 * user/campaign/admin setting). A leaderboard win instead earns a
 * time-boxed rebate window; rebateAmountTry is settled once the window
 * closes by summing the commission actually paid during it, then surfaced
 * to CRM staff for payout via the existing finance flow — money never
 * moves automatically here.
 */
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const app_check_policy_1 = require("../security/app_check_policy");
const staff_permissions_1 = require("../admin/staff_permissions");
const db = () => (0, admin_sdk_1.adminFirestore)();
const PERIOD_TYPES = ['week', 'month', 'year', 'allTime'];
function isoWeekKey(d) {
    const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}
function periodStartDate(type, now) {
    if (type === 'allTime')
        return null;
    if (type === 'year')
        return new Date(now.getFullYear(), 0, 1);
    if (type === 'month')
        return new Date(now.getFullYear(), now.getMonth(), 1);
    const day = now.getDay() || 7;
    const monday = new Date(now);
    monday.setDate(now.getDate() - day + 1);
    monday.setHours(0, 0, 0, 0);
    return monday;
}
function periodKeyFor(type, now) {
    if (type === 'allTime')
        return 'allTime';
    if (type === 'year')
        return String(now.getFullYear());
    if (type === 'month')
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return isoWeekKey(now);
}
function previousPeriodKey(type, now) {
    if (type === 'week') {
        const last = new Date(now);
        last.setDate(now.getDate() - 7);
        return isoWeekKey(last);
    }
    if (type === 'month') {
        const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        return `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}`;
    }
    return String(now.getFullYear() - 1);
}
async function computeLeaderboardForPeriod(type) {
    const now = new Date();
    const start = periodStartDate(type, now);
    const periodKey = periodKeyFor(type, now);
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    const jobsSnap = await db().collection('jobs').where('paymentStage', '==', 'released').get();
    const byProvider = new Map();
    for (const doc of jobsSnap.docs) {
        const data = doc.data();
        if (data.isTestData === true)
            continue;
        const providerId = String(data.providerId ?? data.acceptedProviderId ?? '').trim();
        if (!providerId)
            continue;
        const completedAt = (data.paymentReleasedAt ?? data.completedAt ?? data.updatedAt);
        if (start && completedAt && completedAt.toDate() < start)
            continue;
        const entry = byProvider.get(providerId) ?? { jobs: 0, earnings: 0 };
        entry.jobs += 1;
        entry.earnings += Number(data.agreedPrice ?? 0);
        byProvider.set(providerId, entry);
    }
    const reviewsSnap = await db().collection('reviews').get();
    const ratingSums = new Map();
    for (const doc of reviewsSnap.docs) {
        const data = doc.data();
        const providerId = String(data.providerId ?? '').trim();
        if (!providerId || !byProvider.has(providerId))
            continue;
        const createdAt = data.createdAt;
        if (start && createdAt && createdAt.toDate() < start)
            continue;
        const rating = Number(data.rating ?? 0);
        if (!Number.isFinite(rating) || rating <= 0)
            continue;
        const agg = ratingSums.get(providerId) ?? { sum: 0, count: 0 };
        agg.sum += rating;
        agg.count += 1;
        ratingSums.set(providerId, agg);
    }
    const providerIds = [...byProvider.keys()];
    const entries = [];
    const BATCH = 10;
    for (let i = 0; i < providerIds.length; i += BATCH) {
        const chunk = providerIds.slice(i, i + BATCH);
        const snaps = await Promise.all(chunk.map((id) => db().collection('users').doc(id).get()));
        for (const snap of snaps) {
            if (!snap.exists)
                continue;
            const providerId = snap.id;
            const stats = byProvider.get(providerId);
            if (!stats)
                continue;
            const ratingAgg = ratingSums.get(providerId);
            const avgRating = ratingAgg && ratingAgg.count > 0 ? ratingAgg.sum / ratingAgg.count : 0;
            const data = snap.data() ?? {};
            const providerName = String(data.publicDisplayName ?? data.displayName ?? 'Usta');
            // Unrated-in-period volume ranks as if rating=1 (worst case) rather than
            // being dropped, so quality still gates the top of the board.
            const score = stats.jobs * (avgRating > 0 ? avgRating : 1);
            entries.push({
                providerId,
                providerName,
                completedJobs: stats.jobs,
                avgRating: Math.round(avgRating * 100) / 100,
                netEarnings: Math.round(stats.earnings * 100) / 100,
                score: Math.round(score * 100) / 100,
            });
        }
    }
    entries.sort((a, b) => b.score - a.score);
    const ranked = entries.slice(0, 200).map((e, idx) => ({ ...e, rank: idx + 1 }));
    await db()
        .collection('provider_leaderboard_periods')
        .doc(`${type}_${periodKey}`)
        .set({
        periodType: type,
        periodKey,
        computedAt: FieldValue.serverTimestamp(),
        entries: ranked,
    });
}
exports.providerLeaderboardCron = (0, scheduler_1.onSchedule)({ schedule: '15 2 * * *', timeZone: 'Europe/Istanbul' }, async () => {
    for (const type of PERIOD_TYPES) {
        await computeLeaderboardForPeriod(type);
    }
});
async function getProviderLeaderboardHandler(request) {
    (0, app_check_policy_1.observeAppCheckToken)(request, 'getProviderLeaderboard');
    const uid = String(request.auth?.uid ?? '').trim();
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const periodType = String(request.data?.periodType ?? 'week');
    if (!PERIOD_TYPES.includes(periodType)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz periyot.');
    }
    const view = request.data?.view === 'provider' ? 'provider' : 'customer';
    const now = new Date();
    const periodKey = periodKeyFor(periodType, now);
    const docId = `${periodType}_${periodKey}`;
    const snap = await db().collection('provider_leaderboard_periods').doc(docId).get();
    const entries = snap.exists ? (snap.data()?.entries ?? []) : [];
    if (view === 'provider') {
        const userSnap = await db().collection('users').doc(uid).get();
        const isProvider = userSnap.exists && userSnap.data()?.isProvider === true;
        if (!isProvider) {
            throw new https_1.HttpsError('permission-denied', 'Bu görünüm sadece ustalar için.');
        }
        // An usta sees their own earnings only: with one finished job the sum is
        // the price another usta asked for it.
        return {
            periodType,
            periodKey,
            entries: entries.map((e) => {
                if (e.providerId === uid)
                    return e;
                const { netEarnings: _hidden, ...rest } = e;
                return rest;
            }),
        };
    }
    const publicEntries = entries.map((e) => ({
        rank: e.rank,
        providerId: e.providerId,
        providerName: e.providerName,
        avgRating: e.avgRating,
        completedJobs: e.completedJobs,
    }));
    return { periodType, periodKey, entries: publicEntries };
}
exports.getProviderLeaderboard = (0, https_1.onCall)({ region: 'us-central1' }, getProviderLeaderboardHandler);
const REWARD_RULES = {
    week: { cashBonusTry: 0, rebatePercent: 5, rebateDays: 7 },
    month: { cashBonusTry: 250, rebatePercent: 7, rebateDays: 30 },
    year: { cashBonusTry: 1000, rebatePercent: 10, rebateDays: 30 },
};
async function applyRewardForPeriod(type, now) {
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    const periodKey = previousPeriodKey(type, now);
    const snap = await db().collection('provider_leaderboard_periods').doc(`${type}_${periodKey}`).get();
    if (!snap.exists)
        return;
    const entries = (snap.data()?.entries ?? []);
    const winner = entries[0];
    const providerId = winner ? String(winner.providerId ?? '').trim() : '';
    if (!providerId)
        return;
    const rewardId = `${type}_${periodKey}_${providerId}`;
    const rewardRef = db().collection('provider_rewards').doc(rewardId);
    if ((await rewardRef.get()).exists)
        return; // idempotent — cron may run more than once a day
    const rule = REWARD_RULES[type];
    const rebateStartAt = now;
    const rebateExpiresAt = new Date(now.getTime() + rule.rebateDays * 86400000);
    await rewardRef.set({
        providerId,
        providerName: String(winner.providerName ?? ''),
        periodType: type,
        periodKey,
        rank: 1,
        cashBonusTry: rule.cashBonusTry,
        cashBonusStatus: rule.cashBonusTry > 0 ? 'pending_payout' : 'not_applicable',
        rebatePercent: rule.rebatePercent,
        rebateStartAt: FieldValue.serverTimestamp(),
        rebateExpiresAt,
        rebateStatus: 'active',
        rebateAmountTry: null,
        createdAt: FieldValue.serverTimestamp(),
    });
    await db()
        .collection('users')
        .doc(providerId)
        .set({
        activeLeaderboardBadge: {
            type: `${type}_champion`,
            periodKey,
            rebatePercent: rule.rebatePercent,
            rebateStartAt,
            rebateExpiresAt,
        },
    }, { merge: true });
}
exports.applyLeaderboardRewardsCron = (0, scheduler_1.onSchedule)({ schedule: '30 3 * * *', timeZone: 'Europe/Istanbul' }, async () => {
    const now = new Date();
    if (now.getDay() === 1)
        await applyRewardForPeriod('week', now);
    if (now.getDate() === 1)
        await applyRewardForPeriod('month', now);
    if (now.getMonth() === 0 && now.getDate() === 1)
        await applyRewardForPeriod('year', now);
});
/** Settles the rebate TRY amount once a reward's rebate window has closed, by
 * summing the commission actually paid on jobs completed during that window.
 * Leaves the reward at 'ready_for_payout' for CRM staff to action manually —
 * this never auto-credits a wallet (see file header). */
exports.settleLeaderboardRebatesCron = (0, scheduler_1.onSchedule)({ schedule: '45 3 * * *', timeZone: 'Europe/Istanbul' }, async () => {
    const now = new Date();
    const dueSnap = await db()
        .collection('provider_rewards')
        .where('rebateStatus', '==', 'active')
        .get();
    for (const doc of dueSnap.docs) {
        const reward = doc.data();
        // Checked here, not in the query: that needs a composite index.
        const dueAt = reward.rebateExpiresAt;
        if (!dueAt?.toDate || dueAt.toDate() > now)
            continue;
        const providerId = String(reward.providerId ?? '').trim();
        const rebateStartAt = reward.rebateStartAt?.toDate();
        const rebateExpiresAt = reward.rebateExpiresAt;
        const expiresDate = rebateExpiresAt instanceof Date ? rebateExpiresAt : rebateExpiresAt?.toDate();
        if (!providerId || !rebateStartAt || !expiresDate)
            continue;
        const jobsSnap = await db()
            .collection('jobs')
            .where('providerId', '==', providerId)
            .where('paymentStage', '==', 'released')
            .get();
        let commissionPaid = 0;
        for (const jobDoc of jobsSnap.docs) {
            const job = jobDoc.data();
            if (job.isTestData === true)
                continue;
            const releasedAt = (job.paymentReleasedAt ?? job.completedAt ?? job.updatedAt);
            const releasedDate = releasedAt?.toDate();
            if (!releasedDate || releasedDate < rebateStartAt || releasedDate > expiresDate)
                continue;
            commissionPaid += Number(job.platformFeeNet ?? 0);
        }
        const rebatePercent = Number(reward.rebatePercent ?? 0);
        const rebateAmountTry = Math.round(commissionPaid * (rebatePercent / 100) * 100) / 100;
        await doc.ref.set({ rebateAmountTry, rebateStatus: 'ready_for_payout' }, { merge: true });
    }
});
async function listPendingLeaderboardRewardsHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'growth.analytics.read');
    // Not filtered server-side by status — a monthly/yearly reward carries both
    // a cash bonus and a rebate that close out independently, so "pending"
    // isn't a single field. The CRM screen shows the most recent 100 and lets
    // staff see which parts (if any) are already settled.
    const snap = await db().collection('provider_rewards').orderBy('createdAt', 'desc').limit(100).get();
    return { rewards: snap.docs.map((d) => ({ id: d.id, ...d.data() })) };
}
exports.listPendingLeaderboardRewards = (0, https_1.onCall)({ region: 'us-central1' }, listPendingLeaderboardRewardsHandler);
async function markLeaderboardRewardPaidHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'growth.analytics.read');
    const rewardId = String(request.data?.rewardId ?? '').trim();
    if (!rewardId)
        throw new https_1.HttpsError('invalid-argument', 'rewardId gerekli.');
    const ref = db().collection('provider_rewards').doc(rewardId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Ödül kaydı bulunamadı.');
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    await ref.set({
        cashBonusStatus: 'paid',
        cashBonusPaidAt: FieldValue.serverTimestamp(),
        cashBonusPaidByUid: ctx.uid,
    }, { merge: true });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'leaderboard_reward_marked_paid',
        actorUid: ctx.uid,
        rewardId,
    });
    return { ok: true };
}
exports.markLeaderboardRewardPaid = (0, https_1.onCall)({ region: 'us-central1' }, markLeaderboardRewardPaidHandler);
async function markLeaderboardRebateSettledHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'growth.analytics.read');
    const rewardId = String(request.data?.rewardId ?? '').trim();
    if (!rewardId)
        throw new https_1.HttpsError('invalid-argument', 'rewardId gerekli.');
    const ref = db().collection('provider_rewards').doc(rewardId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Ödül kaydı bulunamadı.');
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    await ref.set({
        rebateStatus: 'settled',
        rebateSettledAt: FieldValue.serverTimestamp(),
        rebateSettledByUid: ctx.uid,
    }, { merge: true });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'leaderboard_rebate_marked_settled',
        actorUid: ctx.uid,
        rewardId,
    });
    return { ok: true };
}
exports.markLeaderboardRebateSettled = (0, https_1.onCall)({ region: 'us-central1' }, markLeaderboardRebateSettledHandler);
