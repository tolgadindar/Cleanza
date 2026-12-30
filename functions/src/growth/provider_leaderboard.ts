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
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { observeAppCheckToken } from '../security/app_check_policy';
import { assertStaffPermission, loadStaffContext, writeStaffAudit } from '../admin/staff_permissions';

const db = () => adminFirestore();

type PeriodType = 'week' | 'month' | 'year' | 'allTime';
const PERIOD_TYPES: PeriodType[] = ['week', 'month', 'year', 'allTime'];

interface LeaderboardEntry {
  providerId: string;
  providerName: string;
  completedJobs: number;
  avgRating: number;
  netEarnings: number;
  score: number;
}

function isoWeekKey(d: Date): string {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function periodStartDate(type: PeriodType, now: Date): Date | null {
  if (type === 'allTime') return null;
  if (type === 'year') return new Date(now.getFullYear(), 0, 1);
  if (type === 'month') return new Date(now.getFullYear(), now.getMonth(), 1);
  const day = now.getDay() || 7;
  const monday = new Date(now);
  monday.setDate(now.getDate() - day + 1);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

function periodKeyFor(type: PeriodType, now: Date): string {
  if (type === 'allTime') return 'allTime';
  if (type === 'year') return String(now.getFullYear());
  if (type === 'month') return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return isoWeekKey(now);
}

function previousPeriodKey(type: 'week' | 'month' | 'year', now: Date): string {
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

async function computeLeaderboardForPeriod(type: PeriodType): Promise<void> {
  const now = new Date();
  const start = periodStartDate(type, now);
  const periodKey = periodKeyFor(type, now);
  const FieldValue = adminFieldValue();

  const jobsSnap = await db().collection('jobs').where('paymentStage', '==', 'released').get();

  const byProvider = new Map<string, { jobs: number; earnings: number }>();
  for (const doc of jobsSnap.docs) {
    const data = doc.data();
    if (data.isTestData === true) continue;
    const providerId = String(data.providerId ?? data.acceptedProviderId ?? '').trim();
    if (!providerId) continue;
    const completedAt = (data.paymentReleasedAt ?? data.completedAt ?? data.updatedAt) as
      | FirebaseFirestore.Timestamp
      | undefined;
    if (start && completedAt && completedAt.toDate() < start) continue;
    const entry = byProvider.get(providerId) ?? { jobs: 0, earnings: 0 };
    entry.jobs += 1;
    entry.earnings += Number(data.agreedPrice ?? 0);
    byProvider.set(providerId, entry);
  }

  const reviewsSnap = await db().collection('reviews').get();
  const ratingSums = new Map<string, { sum: number; count: number }>();
  for (const doc of reviewsSnap.docs) {
    const data = doc.data();
    const providerId = String(data.providerId ?? '').trim();
    if (!providerId || !byProvider.has(providerId)) continue;
    const createdAt = data.createdAt as FirebaseFirestore.Timestamp | undefined;
    if (start && createdAt && createdAt.toDate() < start) continue;
    const rating = Number(data.rating ?? 0);
    if (!Number.isFinite(rating) || rating <= 0) continue;
    const agg = ratingSums.get(providerId) ?? { sum: 0, count: 0 };
    agg.sum += rating;
    agg.count += 1;
    ratingSums.set(providerId, agg);
  }

  const providerIds = [...byProvider.keys()];
  const entries: LeaderboardEntry[] = [];
  const BATCH = 10;
  for (let i = 0; i < providerIds.length; i += BATCH) {
    const chunk = providerIds.slice(i, i + BATCH);
    const snaps = await Promise.all(chunk.map((id) => db().collection('users').doc(id).get()));
    for (const snap of snaps) {
      if (!snap.exists) continue;
      const providerId = snap.id;
      const stats = byProvider.get(providerId);
      if (!stats) continue;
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

export const providerLeaderboardCron = onSchedule(
  { schedule: '15 2 * * *', timeZone: 'Europe/Istanbul' },
  async () => {
    for (const type of PERIOD_TYPES) {
      await computeLeaderboardForPeriod(type);
    }
  },
);

export async function getProviderLeaderboardHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'getProviderLeaderboard');
  const uid = String(request.auth?.uid ?? '').trim();
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const periodType = String(request.data?.periodType ?? 'week') as PeriodType;
  if (!PERIOD_TYPES.includes(periodType)) {
    throw new HttpsError('invalid-argument', 'Geçersiz periyot.');
  }
  const view = request.data?.view === 'provider' ? 'provider' : 'customer';
  const now = new Date();
  const periodKey = periodKeyFor(periodType, now);
  const docId = `${periodType}_${periodKey}`;
  const snap = await db().collection('provider_leaderboard_periods').doc(docId).get();
  const entries = snap.exists ? ((snap.data()?.entries ?? []) as Record<string, unknown>[]) : [];

  if (view === 'provider') {
    const userSnap = await db().collection('users').doc(uid).get();
    const isProvider = userSnap.exists && userSnap.data()?.isProvider === true;
    if (!isProvider) {
      throw new HttpsError('permission-denied', 'Bu görünüm sadece ustalar için.');
    }
    // An usta sees their own earnings only: with one finished job the sum is
    // the price another usta asked for it.
    return {
      periodType,
      periodKey,
      entries: entries.map((e) => {
        if (e.providerId === uid) return e;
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

export const getProviderLeaderboard = onCall({ region: 'us-central1' }, getProviderLeaderboardHandler);

const REWARD_RULES: Record<'week' | 'month' | 'year', { cashBonusTry: number; rebatePercent: number; rebateDays: number }> = {
  week: { cashBonusTry: 0, rebatePercent: 5, rebateDays: 7 },
  month: { cashBonusTry: 250, rebatePercent: 7, rebateDays: 30 },
  year: { cashBonusTry: 1000, rebatePercent: 10, rebateDays: 30 },
};

async function applyRewardForPeriod(type: 'week' | 'month' | 'year', now: Date): Promise<void> {
  const FieldValue = adminFieldValue();
  const periodKey = previousPeriodKey(type, now);
  const snap = await db().collection('provider_leaderboard_periods').doc(`${type}_${periodKey}`).get();
  if (!snap.exists) return;
  const entries = (snap.data()?.entries ?? []) as Record<string, unknown>[];
  const winner = entries[0];
  const providerId = winner ? String(winner.providerId ?? '').trim() : '';
  if (!providerId) return;

  const rewardId = `${type}_${periodKey}_${providerId}`;
  const rewardRef = db().collection('provider_rewards').doc(rewardId);
  if ((await rewardRef.get()).exists) return; // idempotent — cron may run more than once a day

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
    .set(
      {
        activeLeaderboardBadge: {
          type: `${type}_champion`,
          periodKey,
          rebatePercent: rule.rebatePercent,
          rebateStartAt,
          rebateExpiresAt,
        },
      },
      { merge: true },
    );
}

export const applyLeaderboardRewardsCron = onSchedule(
  { schedule: '30 3 * * *', timeZone: 'Europe/Istanbul' },
  async () => {
    const now = new Date();
    if (now.getDay() === 1) await applyRewardForPeriod('week', now);
    if (now.getDate() === 1) await applyRewardForPeriod('month', now);
    if (now.getMonth() === 0 && now.getDate() === 1) await applyRewardForPeriod('year', now);
  },
);

/** Settles the rebate TRY amount once a reward's rebate window has closed, by
 * summing the commission actually paid on jobs completed during that window.
 * Leaves the reward at 'ready_for_payout' for CRM staff to action manually —
 * this never auto-credits a wallet (see file header). */
export const settleLeaderboardRebatesCron = onSchedule(
  { schedule: '45 3 * * *', timeZone: 'Europe/Istanbul' },
  async () => {
    const now = new Date();
    const dueSnap = await db()
      .collection('provider_rewards')
      .where('rebateStatus', '==', 'active')
      .get();
    for (const doc of dueSnap.docs) {
      const reward = doc.data();
      // Checked here, not in the query: that needs a composite index.
      const dueAt = reward.rebateExpiresAt as FirebaseFirestore.Timestamp | undefined;
      if (!dueAt?.toDate || dueAt.toDate() > now) continue;
      const providerId = String(reward.providerId ?? '').trim();
      const rebateStartAt = (reward.rebateStartAt as FirebaseFirestore.Timestamp | undefined)?.toDate();
      const rebateExpiresAt = (reward.rebateExpiresAt as FirebaseFirestore.Timestamp | Date | undefined) as
        | FirebaseFirestore.Timestamp
        | Date
        | undefined;
      const expiresDate = rebateExpiresAt instanceof Date ? rebateExpiresAt : rebateExpiresAt?.toDate();
      if (!providerId || !rebateStartAt || !expiresDate) continue;

      const jobsSnap = await db()
        .collection('jobs')
        .where('providerId', '==', providerId)
        .where('paymentStage', '==', 'released')
        .get();

      let commissionPaid = 0;
      for (const jobDoc of jobsSnap.docs) {
        const job = jobDoc.data();
        if (job.isTestData === true) continue;
        const releasedAt = (job.paymentReleasedAt ?? job.completedAt ?? job.updatedAt) as
          | FirebaseFirestore.Timestamp
          | undefined;
        const releasedDate = releasedAt?.toDate();
        if (!releasedDate || releasedDate < rebateStartAt || releasedDate > expiresDate) continue;
        commissionPaid += Number(job.platformFeeNet ?? 0);
      }

      const rebatePercent = Number(reward.rebatePercent ?? 0);
      const rebateAmountTry = Math.round(commissionPaid * (rebatePercent / 100) * 100) / 100;

      await doc.ref.set(
        { rebateAmountTry, rebateStatus: 'ready_for_payout' },
        { merge: true },
      );
    }
  },
);

export async function listPendingLeaderboardRewardsHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'growth.analytics.read');
  // Not filtered server-side by status — a monthly/yearly reward carries both
  // a cash bonus and a rebate that close out independently, so "pending"
  // isn't a single field. The CRM screen shows the most recent 100 and lets
  // staff see which parts (if any) are already settled.
  const snap = await db().collection('provider_rewards').orderBy('createdAt', 'desc').limit(100).get();
  return { rewards: snap.docs.map((d) => ({ id: d.id, ...d.data() })) };
}

export const listPendingLeaderboardRewards = onCall(
  { region: 'us-central1' },
  listPendingLeaderboardRewardsHandler,
);

export async function markLeaderboardRewardPaidHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'growth.analytics.read');
  const rewardId = String(request.data?.rewardId ?? '').trim();
  if (!rewardId) throw new HttpsError('invalid-argument', 'rewardId gerekli.');
  const ref = db().collection('provider_rewards').doc(rewardId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Ödül kaydı bulunamadı.');
  const FieldValue = adminFieldValue();
  await ref.set(
    {
      cashBonusStatus: 'paid',
      cashBonusPaidAt: FieldValue.serverTimestamp(),
      cashBonusPaidByUid: ctx.uid,
    },
    { merge: true },
  );
  await writeStaffAudit({
    eventType: 'leaderboard_reward_marked_paid',
    actorUid: ctx.uid,
    rewardId,
  });
  return { ok: true };
}

export const markLeaderboardRewardPaid = onCall(
  { region: 'us-central1' },
  markLeaderboardRewardPaidHandler,
);

export async function markLeaderboardRebateSettledHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'growth.analytics.read');
  const rewardId = String(request.data?.rewardId ?? '').trim();
  if (!rewardId) throw new HttpsError('invalid-argument', 'rewardId gerekli.');
  const ref = db().collection('provider_rewards').doc(rewardId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Ödül kaydı bulunamadı.');
  const FieldValue = adminFieldValue();
  await ref.set(
    {
      rebateStatus: 'settled',
      rebateSettledAt: FieldValue.serverTimestamp(),
      rebateSettledByUid: ctx.uid,
    },
    { merge: true },
  );
  await writeStaffAudit({
    eventType: 'leaderboard_rebate_marked_settled',
    actorUid: ctx.uid,
    rewardId,
  });
  return { ok: true };
}

export const markLeaderboardRebateSettled = onCall(
  { region: 'us-central1' },
  markLeaderboardRebateSettledHandler,
);
