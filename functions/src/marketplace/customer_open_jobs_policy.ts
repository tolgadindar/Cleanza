/**
 * Phase 20 — Multiple independent customer jobs policy.
 */
import { HttpsError } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';

import { maxOpenJobsForUser } from '../test_accounts/approved_sandbox_test_policy';

/**
 * Default caps when no user context is available (production). The real
 * per-call limit normally comes from `maxOpenJobsForUser` below, which
 * reads `approved_sandbox_test_policy.ts`'s PRODUCTION/SANDBOX constants —
 * keep this fallback in sync with those (raised 10 -> 25, 16 Kasım 2026).
 */
export const MAX_OPEN_CUSTOMER_JOBS_SANDBOX = 100;
export const MAX_OPEN_CUSTOMER_JOBS_LIVE = 25;

/** Terminal / closed statuses — not counted toward open limit. */
export const CUSTOMER_JOB_TERMINAL_STATUSES = new Set([
  'completed',
  'cancelled',
  'canceled',
  'customer_cancelled',
  'discovery_cancelled',
  'project_completed',
  'provider_cancelled',
  'rejected',
  'closed',
  'refunded',
  'dispute_resolved',
  'job_closed',
  'finalized',
  'archived',
  'expired',
]);

export function maxOpenCustomerJobs(environment: 'sandbox' | 'live'): number {
  return environment === 'live' ? MAX_OPEN_CUSTOMER_JOBS_LIVE : MAX_OPEN_CUSTOMER_JOBS_SANDBOX;
}

export function isOpenCustomerJobStatus(status: unknown): boolean {
  const normalized = String(status ?? '').trim().toLowerCase();
  if (!normalized) return true;
  return !CUSTOMER_JOB_TERMINAL_STATUSES.has(normalized);
}

export async function countOpenCustomerJobs(customerId: string): Promise<number> {
  const snap = await adminFirestore()
    .collection('jobs')
    .where('customerId', '==', customerId)
    .limit(50)
    .get();
  return snap.docs.filter((d) => isOpenCustomerJobStatus(d.data()?.status)).length;
}

export async function assertCustomerOpenJobLimit(
  customerId: string,
  environment: 'sandbox' | 'live',
  user?: Record<string, unknown>,
): Promise<{ openCount: number; maxAllowed: number }> {
  const openCount = await countOpenCustomerJobs(customerId);
  const maxAllowed =
    user != null ? maxOpenJobsForUser(user) : maxOpenCustomerJobs(environment);
  if (openCount >= maxAllowed) {
    throw new HttpsError(
      'resource-exhausted',
      `En fazla ${maxAllowed} aktif iş talebiniz olabilir. Mevcut işlerinizden birini tamamlayın veya iptal edin.`,
      { reasonCode: 'max_open_customer_jobs', openCount, maxAllowed },
    );
  }
  return { openCount, maxAllowed };
}
