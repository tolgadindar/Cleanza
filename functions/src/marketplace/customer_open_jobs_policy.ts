/**
 * Phase 20 — Multiple independent customer jobs policy.
 */
import { HttpsError } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';

export const MAX_OPEN_CUSTOMER_JOBS_SANDBOX = 10;
export const MAX_OPEN_CUSTOMER_JOBS_LIVE = 10;

/** Terminal / closed statuses — not counted toward open limit. */
export const CUSTOMER_JOB_TERMINAL_STATUSES = new Set([
  'completed',
  'cancelled',
  'canceled',
  'closed',
  'refunded',
  'dispute_resolved',
  'job_closed',
  'finalized',
  'archived',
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
): Promise<{ openCount: number; maxAllowed: number }> {
  const openCount = await countOpenCustomerJobs(customerId);
  const maxAllowed = maxOpenCustomerJobs(environment);
  if (openCount >= maxAllowed) {
    throw new HttpsError(
      'resource-exhausted',
      `En fazla ${maxAllowed} aktif iş talebiniz olabilir. Mevcut işlerinizden birini tamamlayın veya iptal edin.`,
      { reasonCode: 'max_open_customer_jobs', openCount, maxAllowed },
    );
  }
  return { openCount, maxAllowed };
}
