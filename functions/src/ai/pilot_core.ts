/**
 * Phase 18 — İzmir pilot readiness evaluation (advisory only).
 */
import { IZMIR_PILOT_TARGET, normalizeMarketKey } from '../admin/market_location_policy';

export type ReadinessStatus = 'ready' | 'warning' | 'blocked' | 'not_tested';

export type ReadinessCheck = {
  checkId: string;
  label: string;
  status: ReadinessStatus;
  detail: string;
};

type PilotRow = Record<string, unknown>;

export type PilotOfferRisk = {
  jobId: string;
  ageMinutes: number | null;
  category: string;
  district: string;
};

export function buildPilotOfferRiskQueue(ctx: {
  jobs: PilotRow[];
  offers: PilotRow[];
  nowMs?: number;
  limit?: number;
}): PilotOfferRisk[] {
  const nowMs = ctx.nowMs ?? Date.now();
  const offerJobIds = new Set(
    ctx.offers.map((row) => String(row.jobId ?? '').trim()).filter(Boolean),
  );
  return ctx.jobs
    .filter((job) => {
      const status = String(job.status ?? '').toLowerCase();
      const jobId = String(job.id ?? job.jobId ?? '').trim();
      return jobId
        && !offerJobIds.has(jobId)
        && !['completed', 'closed', 'cancelled'].includes(status);
    })
    .map((job) => {
      const createdAt = timestampMillis(job.createdAt ?? job.publishedAt);
      return {
        jobId: String(job.id ?? job.jobId).trim(),
        ageMinutes: createdAt === null
          ? null
          : Math.max(0, Math.round((nowMs - createdAt) / 60_000)),
        category: String(job.categoryName ?? job.category ?? job.serviceCategory ?? '').trim(),
        district: String(job.district ?? job.serviceDistrict ?? '').trim(),
      };
    })
    .sort((a, b) => {
      if (a.ageMinutes === null) return 1;
      if (b.ageMinutes === null) return -1;
      return b.ageMinutes - a.ageMinutes;
    })
    .slice(0, Math.max(1, ctx.limit ?? 20));
}

/**
 * Restricts jobs/offers/payments rows to a single pilot city before they feed
 * the funnel/risk metrics below. Without this, `getPilotMonitoringOverview`
 * silently mixed jobs from every city into the "İzmir Pilot İzleme" panel
 * (offers/payments carry no city field of their own, so they are scoped by
 * membership in the city-filtered job set).
 */
export function scopePilotRowsToCity(
  ctx: { jobs: PilotRow[]; offers: PilotRow[]; payments: PilotRow[] },
  cityKey: string,
): { jobs: PilotRow[]; offers: PilotRow[]; payments: PilotRow[] } {
  const jobs = ctx.jobs.filter(
    (row) => normalizeMarketKey(String(row.city ?? row.serviceCity ?? '')) === cityKey,
  );
  const jobIds = new Set(jobs.map((row) => String(row.id ?? row.jobId ?? '')));
  return {
    jobs,
    offers: ctx.offers.filter((row) => jobIds.has(String(row.jobId ?? ''))),
    payments: ctx.payments.filter((row) => jobIds.has(String(row.jobId ?? ''))),
  };
}

export function buildPilotFunnelSummary(ctx: {
  jobs: PilotRow[];
  offers: PilotRow[];
  payments: PilotRow[];
  nowMs?: number;
}): Record<string, number> {
  const nowMs = ctx.nowMs ?? Date.now();
  const offerJobIds = new Set(
    ctx.offers.map((row) => String(row.jobId ?? '').trim()).filter(Boolean),
  );
  const acceptedJobIds = new Set(
    ctx.offers
      .filter((row) => ['accepted', 'selected', 'won'].includes(String(row.status ?? '').toLowerCase()))
      .map((row) => String(row.jobId ?? '').trim())
      .filter(Boolean),
  );
  for (const job of ctx.jobs) {
    const jobId = String(job.id ?? job.jobId ?? '').trim();
    if (jobId && (job.selectedOfferId || job.acceptedOfferId)) acceptedJobIds.add(jobId);
  }
  const paidJobIds = new Set(
    ctx.payments
      .filter((row) => ['paid', 'paid_held', 'released', 'completed', 'success'].includes(
        String(row.status ?? row.paymentStatus ?? '').toLowerCase(),
      ))
      .map((row) => String(row.jobId ?? '').trim())
      .filter(Boolean),
  );
  // Mock-paid jobs (sandbox pilot testing) record payment on the job document
  // itself via completeMockJobPayment — they never create a `payments`
  // collection row, so the check above alone always misses them.
  for (const job of ctx.jobs) {
    const jobId = String(job.id ?? job.jobId ?? '').trim();
    if (!jobId) continue;
    const jobPaymentStatus = String(job.paymentStatus ?? '').toLowerCase();
    if (
      job.isMockPayment === true ||
      ['mock_paid', 'paid', 'paid_held', 'completed', 'provider_release_approved'].includes(jobPaymentStatus)
    ) {
      paidJobIds.add(jobId);
    }
  }
  const completed = ctx.jobs.filter((row) => ['completed', 'closed'].includes(
    String(row.status ?? '').toLowerCase(),
  )).length;
  const cancelled = ctx.jobs.filter((row) => String(row.status ?? '').toLowerCase() === 'cancelled').length;
  const activeWithoutOffer = ctx.jobs.filter((row) => {
    const status = String(row.status ?? '').toLowerCase();
    const jobId = String(row.id ?? row.jobId ?? '').trim();
    return !['completed', 'closed', 'cancelled'].includes(status) && jobId && !offerJobIds.has(jobId);
  }).length;
  const firstOfferAtByJob = new Map<string, number>();
  for (const offer of ctx.offers) {
    const jobId = String(offer.jobId ?? '').trim();
    const createdAt = timestampMillis(offer.createdAt ?? offer.submittedAt);
    if (!jobId || createdAt === null) continue;
    const current = firstOfferAtByJob.get(jobId);
    if (current === undefined || createdAt < current) firstOfferAtByJob.set(jobId, createdAt);
  }
  const firstOfferMinutes: number[] = [];
  const activeWithoutOfferAges: number[] = [];
  for (const job of ctx.jobs) {
    const jobId = String(job.id ?? job.jobId ?? '').trim();
    const createdAt = timestampMillis(job.createdAt ?? job.publishedAt);
    if (!jobId || createdAt === null) continue;
    const firstOfferAt = firstOfferAtByJob.get(jobId);
    if (firstOfferAt !== undefined && firstOfferAt >= createdAt) {
      firstOfferMinutes.push(Math.round((firstOfferAt - createdAt) / 60_000));
      continue;
    }
    const status = String(job.status ?? '').toLowerCase();
    if (!['completed', 'closed', 'cancelled'].includes(status) && !offerJobIds.has(jobId)) {
      activeWithoutOfferAges.push(Math.max(0, Math.round((nowMs - createdAt) / 60_000)));
    }
  }
  firstOfferMinutes.sort((a, b) => a - b);
  const requested = ctx.jobs.length;
  const jobsWithOffer = offerJobIds.size;
  const accepted = acceptedJobIds.size;
  const paid = paidJobIds.size;
  return {
    jobsRequested: requested,
    offersSubmitted: ctx.offers.length,
    jobsWithOffer,
    jobsAccepted: accepted,
    jobsPaid: paid,
    jobsCompleted: completed,
    jobsCancelled: cancelled,
    activeWithoutOffer,
    firstOfferMeasuredJobs: firstOfferMinutes.length,
    firstOfferMedianMinutes: percentile(firstOfferMinutes, 0.5),
    firstOfferP90Minutes: percentile(firstOfferMinutes, 0.9),
    oldestActiveWithoutOfferMinutes: activeWithoutOfferAges.length > 0
      ? Math.max(...activeWithoutOfferAges)
      : 0,
    offerCoveragePercent: requested > 0 ? Math.round((jobsWithOffer / requested) * 100) : 0,
    acceptancePercent: jobsWithOffer > 0 ? Math.round((accepted / jobsWithOffer) * 100) : 0,
    paymentPercent: accepted > 0 ? Math.round((paid / accepted) * 100) : 0,
    completionPercent: paid > 0 ? Math.round((completed / paid) * 100) : 0,
  };
}

function timestampMillis(value: unknown): number | null {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (typeof row.toMillis === 'function') {
    const millis = (row.toMillis as () => unknown)();
    return typeof millis === 'number' && Number.isFinite(millis) ? millis : null;
  }
  const seconds = Number(row.seconds ?? row._seconds);
  const nanoseconds = Number(row.nanoseconds ?? row._nanoseconds ?? 0);
  if (!Number.isFinite(seconds)) return null;
  return (seconds * 1000) + Math.floor(nanoseconds / 1_000_000);
}

function percentile(values: number[], fraction: number): number {
  if (values.length === 0) return 0;
  const index = Math.max(0, Math.ceil(values.length * fraction) - 1);
  return values[index];
}

export function evaluatePilotReadinessChecks(ctx: {
  enabledDistricts: number;
  activeProviders: number;
  categoryCoverage: number;
  academyCompliantProviders: number;
  schedulingReady: boolean | null;
  paymentSandboxReady: boolean | null;
  disputeReady: boolean | null;
  pricingReady: boolean | null;
  aiReady: boolean | null;
  moderationReady: boolean | null;
  cleanJobsCompleted: number;
  criticalOpenIssues: number;
}): { checks: ReadinessCheck[]; overall: ReadinessStatus; blockedCount: number; warningCount: number } {
  const checks: ReadinessCheck[] = [
    mk('districts', 'Etkin ilçeler', ctx.enabledDistricts >= 1 ? 'ready' : 'blocked', `${ctx.enabledDistricts} ilçe`),
    mk('providers', 'Onaylı usta', ctx.activeProviders >= 3 ? 'ready' : ctx.activeProviders >= 1 ? 'warning' : 'blocked', `${ctx.activeProviders} usta`),
    mk('categories', 'Kategori kapsamı', ctx.categoryCoverage >= 3 ? 'ready' : 'warning', `${ctx.categoryCoverage} kategori`),
    mk('academy', 'Akademi uyumu', ctx.academyCompliantProviders >= ctx.activeProviders && ctx.activeProviders > 0 ? 'ready' : 'warning', `${ctx.academyCompliantProviders}/${ctx.activeProviders}`),
    measured('scheduling', 'Takvim hazırlığı', ctx.schedulingReady, false),
    measured('payment', 'iyzico Sandbox', ctx.paymentSandboxReady, true),
    measured('disputes', 'Uyuşmazlık akışı', ctx.disputeReady, false),
    measured('pricing', 'Fiyat tahmini', ctx.pricingReady, false),
    measured('ai', 'AI asistan', ctx.aiReady, false),
    measured('moderation', 'Moderasyon', ctx.moderationReady, false),
    mk('clean_jobs', 'İlk 20 temiz iş', ctx.cleanJobsCompleted >= IZMIR_PILOT_TARGET ? 'ready' : 'warning', `${ctx.cleanJobsCompleted}/${IZMIR_PILOT_TARGET}`),
    mk('p0', 'Kritik açık sorun', ctx.criticalOpenIssues === 0 ? 'ready' : 'blocked', `${ctx.criticalOpenIssues} P0`),
  ];

  let blockedCount = 0;
  let warningCount = 0;
  for (const c of checks) {
    if (c.status === 'blocked') blockedCount += 1;
    if (c.status === 'warning' || c.status === 'not_tested') warningCount += 1;
  }
  let overall: ReadinessStatus = 'ready';
  if (blockedCount > 0) overall = 'blocked';
  else if (warningCount > 0) overall = 'warning';
  return { checks, overall, blockedCount, warningCount };
}

function measured(
  checkId: string,
  label: string,
  value: boolean | null,
  blockWhenFalse: boolean,
): ReadinessCheck {
  if (value === null) return mk(checkId, label, 'not_tested', 'Doğrulanmadı');
  if (value) return mk(checkId, label, 'ready', 'OK');
  return mk(checkId, label, blockWhenFalse ? 'blocked' : 'warning', 'Eksik');
}

function mk(checkId: string, label: string, status: ReadinessStatus, detail: string): ReadinessCheck {
  return { checkId, label, status, detail };
}

export function canAutoActivatePilot(): boolean {
  return false;
}
