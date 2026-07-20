"use strict";
/**
 * Pure direct-service field step order (shared by callable + unit tests).
 * Order: on_the_way → arrived → started → completed.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROVIDER_ADVANCE_ALLOWED_FROM = exports.PROVIDER_ADVANCE_TARGET_STATUS = void 0;
exports.isProviderAdvanceIdempotent = isProviderAdvanceIdempotent;
exports.isProviderAdvanceAllowed = isProviderAdvanceAllowed;
exports.PROVIDER_ADVANCE_TARGET_STATUS = {
    on_the_way: 'provider_on_the_way',
    arrived: 'provider_arrived',
    started: 'work_started',
    completed: 'work_completed',
};
exports.PROVIDER_ADVANCE_ALLOWED_FROM = {
    on_the_way: new Set(['payment_received', 'offer_accepted']),
    arrived: new Set(['provider_on_the_way']),
    started: new Set(['provider_arrived']),
    completed: new Set(['work_started']),
};
function isProviderAdvanceIdempotent(step, currentStatus) {
    const target = exports.PROVIDER_ADVANCE_TARGET_STATUS[step];
    if (target && currentStatus === target)
        return true;
    // Phase 10: after Bitirdim the job may sit in review / OTP / closed.
    if (step === 'completed') {
        return (currentStatus === 'work_completed' ||
            currentStatus === 'correction_required' ||
            currentStatus === 'correction_resubmitted' ||
            currentStatus === 'otp_pending' ||
            currentStatus === 'work_completed_waiting_otp' ||
            currentStatus === 'completed');
    }
    return false;
}
function isProviderAdvanceAllowed(step, currentStatus) {
    if (isProviderAdvanceIdempotent(step, currentStatus))
        return true;
    const allowed = exports.PROVIDER_ADVANCE_ALLOWED_FROM[step];
    if (!allowed)
        return true;
    return allowed.has(currentStatus);
}
