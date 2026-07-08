import { NotificationEventKey } from './notification_types';

const COOLDOWN_MS = 30 * 60 * 1000;

/** Events suppressed for routine noise reduction. */
const SUPPRESSED_EVENTS = new Set<NotificationEventKey>(['jobCreated', 'jobStatusChanged']);

/** Customer-visible status changes worth notifying (others use dedicated events). */
export const CUSTOMER_CRITICAL_JOB_STATUSES = new Set([
  'completed',
  'otp_pending',
  'cancelled',
]);

/** Provider-visible status changes worth dedicated messaging. */
export const PROVIDER_CRITICAL_JOB_STATUSES = new Set([
  'completed',
  'payment_received',
  'cancelled',
]);

export function isEventSuppressed(eventKey: NotificationEventKey): boolean {
  return SUPPRESSED_EVENTS.has(eventKey);
}

export function shouldNotifyJobStatusChange(
  userRole: 'customer' | 'provider',
  newStatus: string,
): boolean {
  if (userRole === 'customer') {
    return CUSTOMER_CRITICAL_JOB_STATUSES.has(newStatus);
  }
  return PROVIDER_CRITICAL_JOB_STATUSES.has(newStatus);
}

export async function hasRecentDuplicateNotification(params: {
  db: FirebaseFirestore.Firestore;
  userId: string;
  eventKey: NotificationEventKey;
  relatedJobId?: string;
  relatedOfferId?: string;
  cooldownMs?: number;
}): Promise<boolean> {
  const {
    db,
    userId,
    eventKey,
    relatedJobId,
    relatedOfferId,
    cooldownMs = COOLDOWN_MS,
  } = params;

  const since = new Date(Date.now() - cooldownMs);
  let query: FirebaseFirestore.Query = db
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
