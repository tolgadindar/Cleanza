/**
 * Writes `users.ustaTier`; nobody else does. Rules and texts: usta_tier_core.ts.
 * Runs when a job closes or reopens, a review or a dispute decision is written
 * and the usta opens "Fiyatlarım"; the nightly run catches what has no event of
 * its own (a refund, an appeal).
 */
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { createNotificationForUser } from '../notifications/notification_engine';
import { sendPushToUser } from '../notifications/push_provider';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { TIER_EARNED_TEXTS, TierStanding, tierStanding, USTA_TIERS, ustaTierOf } from './usta_tier_core';

type Json = Record<string, unknown>;
const db = () => adminFirestore();

/** Null when the account is not an usta's. */
export async function refreshUstaTier(uid: string): Promise<TierStanding | null> {
  const userRef = db().collection('users').doc(uid);
  const user = (await userRef.get()).data() as Json | undefined;
  if (!user || (user.userType !== 'provider' && user.isProvider !== true)) return null;

  const of = async (collection: string, field = 'providerId') =>
    (await db().collection(collection).where(field, '==', uid).get()).docs.map((doc) => ({ ...(doc.data() as Json), id: doc.id }));
  const [accepted, given, reviews, disputes, trustEvents, orders] = await Promise.all([
    of('jobs', 'acceptedProviderId'),
    of('jobs'),
    of('reviews'),
    of('dispute_cases'),
    of('provider_trust_events'),
    of('fixedPriceOrders'),
  ]);
  const standing = tierStanding(uid, {
    jobs: [...new Map([...accepted, ...given].map((job) => [job.id, job])).values()],
    reviews,
    disputes,
    trustEvents,
    orders: Object.fromEntries(orders.map((order) => [order.id, order])),
  }, user.isTestAccount === true);

  const before = ustaTierOf(user);
  if (standing.tier === before) return standing;
  await userRef.set({ ustaTier: standing.tier, ustaTierAt: adminFieldValue().serverTimestamp() }, { merge: true });
  if (standing.tier !== 'usta' && USTA_TIERS.indexOf(standing.tier) > USTA_TIERS.indexOf(before)) {
    await tellTierEarned(uid, standing.tier);
  }
  return standing;
}

/** Once per tier: an usta who loses it and earns it back is not told again. */
async function tellTierEarned(uid: string, tier: keyof typeof TIER_EARNED_TEXTS): Promise<void> {
  const notificationId = `${uid}_ustaTier_${tier}`;
  const copy = TIER_EARNED_TEXTS[tier];
  try {
    if ((await db().collection('notifications').doc(notificationId).get()).exists) return;
    await createNotificationForUser(uid, 'providerApplicationStatus', { ...copy, actionRoute: '/provider_home' }, {
      notificationId,
      channelAllowlist: ['inApp'],
    });
    await sendPushToUser(uid, copy.title, copy.body, { type: 'usta_tier' });
  } catch (error) {
    console.error('USTA_TIER_NOTIFY_FAILED', { uid, error: String(error) });
  }
}

/** For callers whose own work is done: a failure is logged and the nightly run repairs it. */
export async function refreshUstaTierQuietly(uid: unknown): Promise<TierStanding | null> {
  if (typeof uid !== 'string' || !uid) return null;
  return refreshUstaTier(uid).catch((error) => {
    console.error('USTA_TIER_REFRESH_FAILED', { uid, error: String(error) });
    return null;
  });
}

const RECENT_MS = 45 * 24 * 60 * 60 * 1000;

export async function refreshAllUstaTiers(nowMs: number): Promise<number> {
  const [recent, holders] = await Promise.all([
    db().collection('jobs').where('completedAt', '>=', new Date(nowMs - RECENT_MS)).get(),
    db().collection('users').where('ustaTier', 'in', ['rozetli', 'cleanza_ustasi']).get(),
  ]);
  const ids = new Set<string>(holders.docs.map((doc) => doc.id));
  for (const doc of recent.docs) {
    const job = doc.data();
    const uid = job.acceptedProviderId ?? job.providerId;
    if (typeof uid === 'string' && uid) ids.add(uid);
  }
  for (const uid of ids) await refreshUstaTierQuietly(uid);
  return ids.size;
}

export const ustaTierCron = onSchedule({ schedule: '50 2 * * *', timeZone: 'Europe/Istanbul' }, async () => {
  console.log('USTA_TIER_CRON', { ustas: await refreshAllUstaTiers(Date.now()) });
});
