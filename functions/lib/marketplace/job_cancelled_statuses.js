"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CANCELLED_JOB_STATUSES = void 0;
exports.isCancelledJobStatus = isCancelledJobStatus;
exports.isLatePaymentForCancelledJob = isLatePaymentForCancelledJob;
/** Statuses of a job that ended without being done; money must never revive one. */
exports.CANCELLED_JOB_STATUSES = new Set([
    'cancelled',
    'canceled',
    'customer_cancelled',
    'provider_cancelled',
    'discovery_cancelled',
    'rejected',
    'expired',
]);
function isCancelledJobStatus(status) {
    return exports.CANCELLED_JOB_STATUSES.has(String(status ?? '').trim().toLowerCase());
}
/**
 * A payment that iyzico confirmed after the customer had already cancelled.
 * A job that was paid earlier is not one: a repeated callback for it must not
 * start a refund.
 */
function isLatePaymentForCancelledJob(job) {
    return Boolean(job) && isCancelledJobStatus(job?.status) && job?.isPaid !== true;
}
