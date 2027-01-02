"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ustaTierCron = void 0;
exports.refreshUstaTier = refreshUstaTier;
exports.refreshUstaTierQuietly = refreshUstaTierQuietly;
exports.refreshAllUstaTiers = refreshAllUstaTiers;
/**
 * Writes `users.ustaTier`; nobody else does. Rules and texts: usta_tier_core.ts.
 * Runs when a job closes or reopens, a review or a dispute decision is written
 * and the usta opens "Fiyatlarım"; the nightly run catches what has no event of
 * its own (a refund, an appeal).
 */
const scheduler_1 = require("firebase-functions/v2/scheduler");
const notification_engine_1 = require("../notifications/notification_engine");
const push_provider_1 = require("../notifications/push_provider");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const usta_tier_core_1 = require("./usta_tier_core");
const db = () => (0, admin_sdk_1.adminFirestore)();
/** Null when the account is not an usta's. */
async function refreshUstaTier(uid) {
    const userRef = db().collection('users').doc(uid);
    const user = (await userRef.get()).data();
    if (!user || (user.userType !== 'provider' && user.isProvider !== true))
        return null;
    const of = async (collection, field = 'providerId') => (await db().collection(collection).where(field, '==', uid).get()).docs.map((doc) => ({ ...doc.data(), id: doc.id }));
    const [accepted, given, reviews, disputes, trustEvents, orders] = await Promise.all([
        of('jobs', 'acceptedProviderId'),
        of('jobs'),
        of('reviews'),
        of('dispute_cases'),
        of('provider_trust_events'),
        of('fixedPriceOrders'),
    ]);
    const standing = (0, usta_tier_core_1.tierStanding)(uid, {
        jobs: [...new Map([...accepted, ...given].map((job) => [job.id, job])).values()],
        reviews,
        disputes,
        trustEvents,
        orders: Object.fromEntries(orders.map((order) => [order.id, order])),
    }, user.isTestAccount === true);
    const before = (0, usta_tier_core_1.ustaTierOf)(user);
    if (standing.tier === before)
        return standing;
    await userRef.set({ ustaTier: standing.tier, ustaTierAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp() }, { merge: true });
    if (standing.tier !== 'usta' && usta_tier_core_1.USTA_TIERS.indexOf(standing.tier) > usta_tier_core_1.USTA_TIERS.indexOf(before)) {
        await tellTierEarned(uid, standing.tier);
    }
    return standing;
}
/** Once per tier: an usta who loses it and earns it back is not told again. */
async function tellTierEarned(uid, tier) {
    const notificationId = `${uid}_ustaTier_${tier}`;
    const copy = usta_tier_core_1.TIER_EARNED_TEXTS[tier];
    try {
        if ((await db().collection('notifications').doc(notificationId).get()).exists)
            return;
        await (0, notification_engine_1.createNotificationForUser)(uid, 'providerApplicationStatus', { ...copy, actionRoute: '/provider_home' }, {
            notificationId,
            channelAllowlist: ['inApp'],
        });
        await (0, push_provider_1.sendPushToUser)(uid, copy.title, copy.body, { type: 'usta_tier' });
    }
    catch (error) {
        console.error('USTA_TIER_NOTIFY_FAILED', { uid, error: String(error) });
    }
}
/** For callers whose own work is done: a failure is logged and the nightly run repairs it. */
async function refreshUstaTierQuietly(uid) {
    if (typeof uid !== 'string' || !uid)
        return null;
    return refreshUstaTier(uid).catch((error) => {
        console.error('USTA_TIER_REFRESH_FAILED', { uid, error: String(error) });
        return null;
    });
}
const RECENT_MS = 45 * 24 * 60 * 60 * 1000;
async function refreshAllUstaTiers(nowMs) {
    const [recent, holders] = await Promise.all([
        db().collection('jobs').where('completedAt', '>=', new Date(nowMs - RECENT_MS)).get(),
        db().collection('users').where('ustaTier', 'in', ['rozetli', 'cleanza_ustasi']).get(),
    ]);
    const ids = new Set(holders.docs.map((doc) => doc.id));
    for (const doc of recent.docs) {
        const job = doc.data();
        const uid = job.acceptedProviderId ?? job.providerId;
        if (typeof uid === 'string' && uid)
            ids.add(uid);
    }
    for (const uid of ids)
        await refreshUstaTierQuietly(uid);
    return ids.size;
}
exports.ustaTierCron = (0, scheduler_1.onSchedule)({ schedule: '50 2 * * *', timeZone: 'Europe/Istanbul' }, async () => {
    console.log('USTA_TIER_CRON', { ustas: await refreshAllUstaTiers(Date.now()) });
});
