"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROVIDER_CRITICAL_JOB_STATUSES = exports.CUSTOMER_CRITICAL_JOB_STATUSES = void 0;
exports.isEventSuppressed = isEventSuppressed;
exports.shouldNotifyJobStatusChange = shouldNotifyJobStatusChange;
exports.hasRecentDuplicateNotification = hasRecentDuplicateNotification;
const COOLDOWN_MS = 30 * 60 * 1000;
/** Events suppressed for routine noise reduction. */
const SUPPRESSED_EVENTS = new Set(['jobCreated', 'jobStatusChanged']);
/** Customer-visible status changes worth notifying (others use dedicated events). */
exports.CUSTOMER_CRITICAL_JOB_STATUSES = new Set([
    'completed',
    'otp_pending',
    'cancelled',
]);
/** Provider-visible status changes worth dedicated messaging. */
exports.PROVIDER_CRITICAL_JOB_STATUSES = new Set([
    'completed',
    'payment_received',
    'cancelled',
]);
function isEventSuppressed(eventKey) {
    return SUPPRESSED_EVENTS.has(eventKey);
}
function shouldNotifyJobStatusChange(userRole, newStatus) {
    if (userRole === 'customer') {
        return exports.CUSTOMER_CRITICAL_JOB_STATUSES.has(newStatus);
    }
    return exports.PROVIDER_CRITICAL_JOB_STATUSES.has(newStatus);
}
async function hasRecentDuplicateNotification(params) {
    const { db, userId, eventKey, relatedJobId, relatedOfferId, cooldownMs = COOLDOWN_MS, } = params;
    const since = new Date(Date.now() - cooldownMs);
    let query = db
        .collection('notifications')
        .where('userId', '==', userId)
        .where('eventKey', '==', eventKey)
        .where('createdAt', '>=', since)
        .limit(1);
    if (relatedJobId) {
        query = query.where('relatedJobId', '==', relatedJobId);
    }
    if (relatedOfferId) {
        query = query.where('relatedOfferId', '==', relatedOfferId);
    }
    const snap = await query.get();
    return !snap.empty;
}
