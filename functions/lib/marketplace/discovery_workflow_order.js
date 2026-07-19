"use strict";
/**
 * Pure discovery travel step order guards (shared by callable + unit tests).
 * Order: on_the_way → arrived → started (forms_saved is status-preserving).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DISCOVERY_ADVANCE_ALLOWED_FROM = exports.DISCOVERY_ADVANCE_TARGET_STATUS = void 0;
exports.isDiscoveryAdvanceIdempotent = isDiscoveryAdvanceIdempotent;
exports.isDiscoveryAdvanceAllowed = isDiscoveryAdvanceAllowed;
exports.DISCOVERY_ADVANCE_TARGET_STATUS = {
    on_the_way: 'discovery_operator_on_the_way',
    arrived: 'discovery_operator_arrived',
    started: 'discovery_in_progress',
};
exports.DISCOVERY_ADVANCE_ALLOWED_FROM = {
    on_the_way: new Set([
        'discovery_paid_assigned',
        'discovery_scheduled',
        'discovery_assignment_pending',
    ]),
    arrived: new Set(['discovery_operator_on_the_way']),
    started: new Set(['discovery_operator_arrived']),
};
function isDiscoveryAdvanceIdempotent(step, currentStatus) {
    const target = exports.DISCOVERY_ADVANCE_TARGET_STATUS[step];
    return Boolean(target && currentStatus === target);
}
/** Returns false when step is order-gated and currentStatus is not allowed. */
function isDiscoveryAdvanceAllowed(step, currentStatus) {
    if (isDiscoveryAdvanceIdempotent(step, currentStatus))
        return true;
    const allowed = exports.DISCOVERY_ADVANCE_ALLOWED_FROM[step];
    if (!allowed)
        return true;
    return allowed.has(currentStatus);
}
