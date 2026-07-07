import {
  createNotificationForUser,
} from './notification_engine';
import { EVENT_COPY } from './event_catalog';
import { NotificationEventKey } from './notification_types';

export async function notifyJobCreated(params: {
  customerId: string;
  jobId: string;
}) {
  const copy = EVENT_COPY.jobCreated;
  await createNotificationForUser(params.customerId, 'jobCreated', {
    title: copy.title,
    body: copy.body,
    relatedJobId: params.jobId,
    actionRoute: copy.actionRoute,
  }, {
    notificationId: `${params.customerId}_jobCreated_${params.jobId}`,
  });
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
}) {
  const copy = EVENT_COPY.jobStatusChanged;
  await createNotificationForUser(params.userId, 'jobStatusChanged', {
    title: copy.title,
    body: copy.body,
    relatedJobId: params.jobId,
    actionRoute: copy.actionRoute,
  });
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
