import dayjs from 'dayjs';

import { fetchJobs, fetchOffers, fetchOfferAdminFinancials, fetchUsers } from './firestore';
import { resolveOfferFinancialBreakdown } from './pricing';
import type { JobDto, OfferDto, UserDto } from './types';

export type AccountingRow = {
  jobId: string;
  offerId: string;
  customerId: string;
  providerId: string;
  service: string;
  jobStatus: string;
  customerTotal: number;
  providerPayout: number;
  platformFeeNet: number;
  platformFeeVat: number;
  iyzicoFeeGross: number;
  cleanzaNet: number;
  date?: Date;
  isTestData?: boolean;
};

export type AccountingFilters = {
  range: 'today' | 'week' | 'month' | 'custom' | 'all';
  customStart?: Date;
  customEnd?: Date;
  jobStatus?: string;
  category?: string;
  includeTestData?: boolean;
};

export type AccountingTotals = {
  customerTotal: number;
  platformFeeNet: number;
  platformFeeVat: number;
  iyzicoFeeGross: number;
  providerPayout: number;
  cleanzaNet: number;
  pendingPayments: number;
  completedJobs: number;
  cancelledJobs: number;
};

function inRange(date: Date | undefined, filters: AccountingFilters): boolean {
  if (!date) return filters.range === 'all';
  const d = dayjs(date);
  if (filters.range === 'all') return true;
  if (filters.range === 'today') return d.isSame(dayjs(), 'day');
  if (filters.range === 'week') return d.isAfter(dayjs().startOf('week'));
  if (filters.range === 'month') return d.isSame(dayjs(), 'month');
  if (filters.range === 'custom') {
    const start = filters.customStart ? dayjs(filters.customStart).startOf('day') : null;
    const end = filters.customEnd ? dayjs(filters.customEnd).endOf('day') : null;
    if (start && d.isBefore(start)) return false;
    if (end && d.isAfter(end)) return false;
    return true;
  }
  return true;
}

export function buildTestUserIdSet(users: UserDto[]): Set<string> {
  return new Set(users.filter((user) => user.isTestAccount === true).map((user) => user.id));
}

export function isTestAccountingJob(
  job: JobDto,
  testUserIds: Set<string>,
): boolean {
  if (job.isTestAccount === true) return true;
  if (job.customerId && testUserIds.has(job.customerId)) return true;
  if (job.providerId && testUserIds.has(job.providerId)) return true;
  return false;
}

function isTestAccountingRow(
  row: AccountingRow,
  job: JobDto | undefined,
  testUserIds: Set<string>,
): boolean {
  if (job && isTestAccountingJob(job, testUserIds)) return true;
  if (testUserIds.has(row.customerId)) return true;
  if (testUserIds.has(row.providerId)) return true;
  return false;
}

export async function fetchAccountingRows(): Promise<AccountingRow[]> {
  const [offers, jobs, users] = await Promise.all([fetchOffers(), fetchJobs(), fetchUsers()]);
  const jobMap = new Map<string, JobDto>(jobs.map((job) => [job.id, job]));
  const testUserIds = buildTestUserIdSet(users);

  const rows = await Promise.all(
    offers.map(async (offer: OfferDto) => {
      const job = jobMap.get(offer.jobId);
      const adminFinancials = await fetchOfferAdminFinancials(offer.id);
      const financials = resolveOfferFinancialBreakdown(
        offer as Record<string, unknown>,
        adminFinancials,
      );

      const row = {
        jobId: offer.jobId,
        offerId: offer.id,
        customerId: job?.customerId ?? '—',
        providerId: offer.providerId ?? '—',
        service: job?.category ?? '—',
        jobStatus: job?.status ?? '—',
        customerTotal: financials.customerTotal,
        providerPayout: financials.providerPayoutAmount,
        platformFeeNet: financials.platformFeeNet,
        platformFeeVat: financials.platformFeeVat,
        iyzicoFeeGross: financials.iyzicoFeeGross,
        cleanzaNet: financials.cleanzaNetAfterIyzico,
        date: offer.createdAt,
      } satisfies AccountingRow;

      return {
        ...row,
        isTestData: isTestAccountingRow(row, job, testUserIds),
      };
    }),
  );

  return rows;
}

export function filterAccountingJobs(
  jobs: JobDto[],
  testUserIds: Set<string>,
  includeTestData = false,
): JobDto[] {
  if (includeTestData) return jobs;
  return jobs.filter((job) => !isTestAccountingJob(job, testUserIds));
}

export function filterAccountingRows(
  rows: AccountingRow[],
  filters: AccountingFilters,
): AccountingRow[] {
  return rows.filter((row) => {
    if (!filters.includeTestData && row.isTestData) {
      return false;
    }
    if (filters.jobStatus && filters.jobStatus !== 'all' && row.jobStatus !== filters.jobStatus) {
      return false;
    }
    if (filters.category && filters.category !== 'all' && row.service !== filters.category) {
      return false;
    }
    return inRange(row.date, filters);
  });
}

export function summarizeAccounting(
  rows: AccountingRow[],
  jobs: JobDto[],
): AccountingTotals {
  const totals = rows.reduce(
    (acc, row) => ({
      customerTotal: acc.customerTotal + row.customerTotal,
      platformFeeNet: acc.platformFeeNet + row.platformFeeNet,
      platformFeeVat: acc.platformFeeVat + row.platformFeeVat,
      iyzicoFeeGross: acc.iyzicoFeeGross + row.iyzicoFeeGross,
      providerPayout: acc.providerPayout + row.providerPayout,
      cleanzaNet: acc.cleanzaNet + row.cleanzaNet,
      pendingPayments: acc.pendingPayments,
      completedJobs: acc.completedJobs,
      cancelledJobs: acc.cancelledJobs,
    }),
    {
      customerTotal: 0,
      platformFeeNet: 0,
      platformFeeVat: 0,
      iyzicoFeeGross: 0,
      providerPayout: 0,
      cleanzaNet: 0,
      pendingPayments: 0,
      completedJobs: 0,
      cancelledJobs: 0,
    },
  );

  for (const job of jobs) {
    if (job.status === 'completed') totals.completedJobs += 1;
    if (job.status === 'cancelled') totals.cancelledJobs += 1;
    if (
      job.paymentStatus === 'odemeAlinmadi' ||
      job.paymentStatus === 'odeme_alinmadi' ||
      job.paymentStatus === 'pending'
    ) {
      totals.pendingPayments += 1;
    }
  }

  return totals;
}

export function formatTry(value: number): string {
  return `₺${value.toFixed(2)}`;
}
