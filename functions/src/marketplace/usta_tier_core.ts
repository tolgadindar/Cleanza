/**
 * Usta tiers (owner decision 2 Jan 2027): pure rules, no I/O. The only place.
 *
 *   usta           documents, IBAN and company details in order: simple jobs
 *   rozetli        3 jobs finished without trouble, rating 4.5+: medium jobs
 *   cleanza_ustasi 5 medium (or larger) jobs after that, rating 4.7+, no
 *                  complaint decided against them: large jobs too
 *
 * `users.ustaTier` is written by usta_tier.ts alone; firestore.rules keeps it
 * closed to the account owner. It opens prices in "Fiyatlarım" and is the badge
 * customers see. It is not `isBadged`/`providerTier`: those also carry
 * emergency rights, which nobody earns here.
 */
import { trustEventForDecision, type FaultOutcome, type ResolutionCode } from './dispute_core';
import { FIXED_PRICE_JOBS, PriceScope } from './fixed_price_jobs';
import { installationMode } from './product_installation';

type Json = Record<string, unknown>;

export const USTA_TIERS = ['usta', 'rozetli', 'cleanza_ustasi'] as const;
export type UstaTier = (typeof USTA_TIERS)[number];

export const TIER_LABELS: Record<UstaTier, string> = {
  usta: 'Usta',
  rozetli: 'Rozetli Usta',
  cleanza_ustasi: 'Cleanza Ustası',
};
export const TIER_RULES = {
  rozetli: { jobs: 3, rating: 4.5 },
  cleanza_ustasi: { mediumJobs: 5, rating: 4.7 },
} as const;
/** A job from an offer has no written scope; from this usta amount on it counts as medium. */
export const MEDIUM_JOB_AMOUNT = 3000;

/** The tier that may price a job of this scope. */
export const TIER_FOR_SCOPE: Record<PriceScope, UstaTier> = { basit: 'usta', orta: 'rozetli', genis: 'cleanza_ustasi' };

/** Anything unknown is the first tier. */
export const ustaTierOf = (user: Json): UstaTier => USTA_TIERS.find((tier) => tier === user.ustaTier) ?? 'usta';

export const tierAllows = (tier: UstaTier, scope: PriceScope): boolean =>
  USTA_TIERS.indexOf(tier) >= USTA_TIERS.indexOf(TIER_FOR_SCOPE[scope]);

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const ms = (value: unknown): number => (value as { toMillis?: () => number } | null | undefined)?.toMillis?.() ?? 0;
const SCOPE_BY_JOB = new Map(FIXED_PRICE_JOBS.map((job) => [job.id, job.scope]));

/** Everything the tier is computed from, as stored. */
export type TierRecord = {
  jobs: (Json & { id: string })[];
  reviews: Json[];
  disputes: Json[];
  trustEvents: Json[];
  /** `fixedPriceOrders` by job id: which listed jobs the order held. */
  orders: Record<string, Json>;
};

const isMedium = (job: Json & { id: string }, orders: TierRecord['orders']): boolean => {
  // The amount of a product order holds the product itself.
  if (text(job.jobKind) === 'product_install') return false;
  const items = orders[job.id]?.items;
  if (Array.isArray(items)) {
    return items.some((item) => (SCOPE_BY_JOB.get(text((item as Json | null)?.jobId)) ?? 'basit') !== 'basit');
  }
  return Number(job.agreedPrice) >= MEDIUM_JOB_AMOUNT;
};

/** Decided against the usta and not under appeal. */
const isUpheld = (dispute: Json): boolean =>
  ['resolved', 'closed'].includes(text(dispute.status)) &&
  trustEventForDecision(dispute.faultOutcome as FaultOutcome, dispute.resolutionCode as ResolutionCode) === 'complaint_upheld';

/** Finished, paid for and not given back; a product sold without installation is no visit. */
const isFinishedWork = (job: Json, uid: string): boolean =>
  ['completed', 'project_completed'].includes(text(job.status)) &&
  (text(job.acceptedProviderId) || text(job.providerId)) === uid &&
  text(job.customerId) !== '' && job.customerId !== uid &&
  job.isPaid === true &&
  !['refunded', 'dispute'].includes(text(job.paymentStage)) &&
  installationMode(job) !== 'none';

export type TierStanding = {
  tier: UstaTier;
  jobs: number;
  mediumJobs: number;
  rating: number | null;
  reviewCount: number;
  upheldComplaints: number;
};

/**
 * Each customer counts once per step, so a friend ordering five times does not
 * make a badge. The jobs that earn the badge are not counted again for the
 * step after it.
 */
export function tierStanding(uid: string, record: TierRecord, isTest = false): TierStanding {
  const real = (entry: Json) => (entry.isTestData === true) === isTest;
  const upheld = record.disputes.filter(real).filter(isUpheld);
  const troubled = new Set(upheld.map((dispute) => text(dispute.jobId)));
  // Decisions on disputes are counted above, where an appeal can undo them.
  const otherComplaints = record.trustEvents.filter(real).filter((event) =>
    ['complaint_upheld', 'dispute_provider_fault'].includes(text(event.eventType)) &&
    !text(event.eventKey).startsWith('dispute_decision:'));
  const upheldComplaints = upheld.length + otherComplaints.length;

  const finished = record.jobs
    .filter((job) => real(job) && isFinishedWork(job, uid) && !troubled.has(job.id))
    .sort((a, b) => ms(a.completedAt) - ms(b.completedAt));
  const customers = new Set<unknown>();
  const mediumCustomers = new Set<unknown>();
  for (const job of finished) {
    if (customers.size >= TIER_RULES.rozetli.jobs && isMedium(job, record.orders)) mediumCustomers.add(job.customerId);
    customers.add(job.customerId);
  }

  const ratings = record.reviews.filter(real).map((review) => Number(review.rating)).filter((n) => n >= 1 && n <= 5);
  const rating = ratings.length ? ratings.reduce((sum, n) => sum + n, 0) / ratings.length : null;
  const badge = customers.size >= TIER_RULES.rozetli.jobs && (rating ?? 0) >= TIER_RULES.rozetli.rating;
  const top = badge && mediumCustomers.size >= TIER_RULES.cleanza_ustasi.mediumJobs &&
    (rating ?? 0) >= TIER_RULES.cleanza_ustasi.rating && upheldComplaints === 0;
  return {
    tier: top ? 'cleanza_ustasi' : badge ? 'rozetli' : 'usta',
    jobs: customers.size,
    mediumJobs: mediumCustomers.size,
    rating,
    reviewCount: ratings.length,
    upheldComplaints,
  };
}

const decimal = (value: number): string => value.toLocaleString('tr-TR', { maximumFractionDigits: 1 });

/** What the usta reads about the next tier; null at the top. */
export function nextTierSteps(s: TierStanding): { label: string; steps: { text: string; done: boolean }[] } | null {
  // Rounded down: 4,49 must not read as 4,5.
  const now = s.rating === null ? 'henüz puan yok' : `şimdi ${decimal(Math.floor(s.rating * 10 + 1e-9) / 10)}`;
  const ratingStep = (least: number) => ({
    text: `Müşteri puanınız en az ${decimal(least)} olsun (${now})`,
    done: (s.rating ?? 0) >= least,
  });
  if (s.tier === 'usta') {
    const { jobs, rating } = TIER_RULES.rozetli;
    return {
      label: TIER_LABELS.rozetli,
      steps: [
        { text: `${jobs} farklı müşterinin işini sorunsuz bitirin (${Math.min(s.jobs, jobs)}/${jobs})`, done: s.jobs >= jobs },
        ratingStep(rating),
      ],
    };
  }
  if (s.tier === 'rozetli') {
    const { mediumJobs, rating } = TIER_RULES.cleanza_ustasi;
    return {
      label: TIER_LABELS.cleanza_ustasi,
      steps: [
        {
          text: `${mediumJobs} farklı müşterinin orta büyüklükte işini bitirin (${Math.min(s.mediumJobs, mediumJobs)}/${mediumJobs})`,
          done: s.mediumJobs >= mediumJobs,
        },
        ratingStep(rating),
        { text: 'Hakkınızda haklı bulunan şikâyet olmasın', done: s.upheldComplaints === 0 },
      ],
    };
  }
  return null;
}

/** Told when a tier is earned. New wording needs the owner's approval. */
export const TIER_EARNED_TEXTS: Record<Exclude<UstaTier, 'usta'>, { title: string; body: string }> = {
  rozetli: {
    title: 'Artık Rozetli Ustasınız',
    body: 'Müşteriler rozetinizi profilinizde görüyor. Fiyatlarım sayfasında orta büyüklükteki işler de açıldı, fiyatlarınızı yazabilirsiniz.',
  },
  cleanza_ustasi: {
    title: 'Artık Cleanza Ustasısınız',
    body: 'En üst kademeye çıktınız. Fiyatlarım sayfasında büyük işler de açıldı, fiyatlarınızı yazabilirsiniz.',
  },
};
