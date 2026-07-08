import {
  createNotificationForUser,
} from './notification_engine';
import { EVENT_COPY } from './event_catalog';
import { NotificationEventKey } from './notification_types';

/** Customer job-created notifications are suppressed (noise reduction). */
export async function notifyJobCreated(params: {
  customerId: string;
  jobId: string;
}) {
  console.log('NOTIFY_JOB_CREATED_SUPPRESSED', params);
}

export async function notifyOfferReceived(params: {
  customerId: string;
  jobId: string;
  offerId: string;
}) {
  const copy = EVENT_COPY.offerReceived;
  await createNotificationForUser(params.customerId, 'offerReceived', {
    title: copy.title,
    body: copy.body,
    relatedJobId: params.jobId,
    relatedOfferId: params.offerId,
    actionRoute: copy.actionRoute,
  }, {
    notificationId: `${params.customerId}_offerReceived_${params.offerId}`,
  });
}

export async function notifyOfferAccepted(params: {
  providerId: string;
  jobId: string;
  offerId?: string;
}) {
  const copy = EVENT_COPY.offerAccepted;
  await createNotificationForUser(params.providerId, 'offerAccepted', {
    title: copy.title,
    body: copy.body,
    relatedJobId: params.jobId,
    relatedOfferId: params.offerId,
    actionRoute: copy.actionRoute,
  });
}

export async function notifyJobStatusChanged(params: {
  userId: string;
  jobId: string;
  newStatus?: string;
}) {
  console.log('NOTIFY_JOB_STATUS_CHANGED_SUPPRESSED', params);
}

export async function notifyMessageReceived(params: {
  receiverId: string;
  chatId: string;
}) {
  const copy = EVENT_COPY.messageReceived;
  await createNotificationForUser(params.receiverId, 'messageReceived', {
    title: copy.title,
    body: copy.body,
    relatedChatId: params.chatId,
    actionRoute: copy.actionRoute,
  });
}

export async function notifyProviderApplicationStatus(params: {
  providerId: string;
}) {
  const copy = EVENT_COPY.providerApplicationStatus;
  await createNotificationForUser(params.providerId, 'providerApplicationStatus', {
    title: copy.title,
    body: copy.body,
    actionRoute: copy.actionRoute,
  });
}

export async function notifyPaymentStatus(params: {
  customerId: string;
  jobId: string;
  paymentId?: string;
}) {
  const copy = EVENT_COPY.paymentStatus;
  await createNotificationForUser(params.customerId, 'paymentStatus', {
    title: copy.title,
    body: copy.body,
    relatedJobId: params.jobId,
    relatedPaymentId: params.paymentId,
    actionRoute: copy.actionRoute,
  });
}

export type { NotificationEventKey };
