/** Statuses of a job that ended without being done; money must never revive one. */
export const CANCELLED_JOB_STATUSES = new Set([
  'cancelled',
  'canceled',
  'customer_cancelled',
  'provider_cancelled',
  'discovery_cancelled',
  'rejected',
  'expired',
]);

export function isCancelledJobStatus(status: unknown): boolean {
  return CANCELLED_JOB_STATUSES.has(String(status ?? '').trim().toLowerCase());
}

/**
 * A payment that iyzico confirmed after the customer had already cancelled.
 * A job that was paid earlier is not one: a repeated callback for it must not
 * start a refund.
 */
export function isLatePaymentForCancelledJob(job: Record<string, unknown> | undefined): boolean {
  return Boolean(job) && isCancelledJobStatus(job?.status) && job?.isPaid !== true;
}
