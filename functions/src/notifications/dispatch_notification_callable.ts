import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { EVENT_COPY } from './event_catalog';
import { sendEmailNotification } from './email_provider';
import {
  cancelReminders,
  createNotificationForUser,
} from './notification_engine';
import { notifyOfferReceived } from './notification_triggers_helpers';
import { NOTIFICATION_CHANNEL_SECRETS } from './notification_secrets';
import { NotificationEventKey } from './notification_types';

const callableOptions = { secrets: [...NOTIFICATION_CHANNEL_SECRETS] };

const db = () => admin.firestore();

async function resolveCustomerId(jobId: string): Promise<string | null> {
  const jobDoc = await db().collection('jobs').doc(jobId).get();
  if (!jobDoc.exists) return null;
  const job = jobDoc.data() ?? {};
  return (job.customerId as string | undefined) ?? (job.userId as string | undefined) ?? null;
}

export const dispatchNotification = onCall(callableOptions, async (request) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli');
  }

  const callerUid = request.auth.uid;
  const eventKey = request.data?.eventKey as NotificationEventKey | undefined;
  const jobId = request.data?.jobId as string | undefined;
  const offerId = request.data?.offerId as string | undefined;
  const chatId = request.data?.chatId as string | undefined;
  const targetUserId = request.data?.targetUserId as string | undefined;

  if (!eventKey) {
    throw new HttpsError('invalid-argument', 'eventKey gerekli');
  }

  console.log('NOTIFICATION_ENGINE_STARTED', { callerUid, eventKey, jobId, offerId });

  switch (eventKey) {
    case 'offerReceived': {
      if (!offerId) throw new HttpsError('invalid-argument', 'offerId gerekli');
      const offerDoc = await db().collection('offers').doc(offerId).get();
      if (!offerDoc.exists) throw new HttpsError('not-found', 'Teklif bulunamadı');
      const offer = offerDoc.data() ?? {};
      if (offer.providerId !== callerUid) {
        throw new HttpsError('permission-denied', 'Bu teklif için yetkiniz yok');
      }
      const resolvedJobId = (offer.jobId as string | undefined) ?? jobId;
      if (!resolvedJobId) throw new HttpsError('invalid-argument', 'jobId gerekli');
      const customerId =
        (offer.customerId as string | undefined) ?? (await resolveCustomerId(resolvedJobId));
      if (!customerId) throw new HttpsError('not-found', 'Müşteri bulunamadı');

      // Same sender as onOfferCreated: whichever runs first writes the one notification.
      const notificationId = `${customerId}_offerReceived_${offerId}`;
      const jobSnap = await db().collection('jobs').doc(resolvedJobId).get();
      const createdId = await notifyOfferReceived({
        customerId,
        jobId: resolvedJobId,
        offerId,
        offer,
        job: jobSnap.data(),
      });
      return { notificationId: createdId ?? notificationId, targetUserId: customerId };
    }

    case 'offerAccepted': {
      if (!offerId || !jobId) {
        throw new HttpsError('invalid-argument', 'offerId ve jobId gerekli');
      }
      const jobDoc = await db().collection('jobs').doc(jobId).get();
      if (!jobDoc.exists) throw new HttpsError('not-found', 'İş bulunamadı');
      const job = jobDoc.data() ?? {};
      const customerId = (job.customerId as string | undefined) ?? (job.userId as string | undefined);
      if (customerId !== callerUid) {
        throw new HttpsError('permission-denied', 'Bu işlem için yetkiniz yok');
      }
      const providerId = (job.providerId as string | undefined) ?? targetUserId;
      if (!providerId) throw new HttpsError('not-found', 'Usta bulunamadı');

      await cancelReminders({
        reminderGroupId: `offerReceived_${jobId}_${offerId}`,
        reason: 'offer_accepted',
      }).catch(() => undefined);

      const copy = EVENT_COPY.offerAccepted;
      const notificationId = await createNotificationForUser(providerId, 'offerAccepted', {
        title: copy.title,
        body: copy.body,
        relatedJobId: jobId,
        relatedOfferId: offerId,
        actionRoute: copy.actionRoute,
      });
      return { notificationId, targetUserId: providerId };
    }

    case 'messageReceived': {
      if (!targetUserId || !chatId) {
        throw new HttpsError('invalid-argument', 'targetUserId ve chatId gerekli');
      }
      const copy = EVENT_COPY.messageReceived;
      const notificationId = await createNotificationForUser(targetUserId, 'messageReceived', {
        title: copy.title,
        body: copy.body,
        relatedChatId: chatId,
        actionRoute: copy.actionRoute,
      });
      return { notificationId, targetUserId };
    }

    default:
      throw new HttpsError('invalid-argument', 'Desteklenmeyen eventKey');
  }
});

export const cancelNotificationReminders = onCall(callableOptions, async (request) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli');
  }

  const callerUid = request.auth.uid;
  const jobId = request.data?.jobId as string | undefined;
  const offerId = request.data?.offerId as string | undefined;
  const reminderGroupId = request.data?.reminderGroupId as string | undefined;
  const reason = (request.data?.reason as string | undefined) ?? 'user_action';

  if (!jobId && !reminderGroupId) {
    throw new HttpsError('invalid-argument', 'jobId veya reminderGroupId gerekli');
  }

  if (jobId) {
    const jobDoc = await db().collection('jobs').doc(jobId).get();
    if (!jobDoc.exists) throw new HttpsError('not-found', 'İş bulunamadı');
    const job = jobDoc.data() ?? {};
    const customerId =
      (job.customerId as string | undefined) ?? (job.userId as string | undefined);
    if (customerId !== callerUid) {
      throw new HttpsError('permission-denied', 'Bu işlem için yetkiniz yok');
    }
  }

  await cancelReminders({
    reminderGroupId,
    relatedJobId: jobId,
    relatedOfferId: offerId,
    reason,
  });

  return { cancelled: true };
});

export const createInAppNotification = onCall(callableOptions, async (request) => {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Giriş gerekli');
  const uid = request.auth.uid;
  const jobId = request.data?.jobId as string | undefined;
  if (!jobId) throw new HttpsError('invalid-argument', 'jobId gerekli');

  const jobDoc = await db().collection('jobs').doc(jobId).get();
  if (!jobDoc.exists) throw new HttpsError('not-found', 'İş bulunamadı');
  const job = jobDoc.data() ?? {};
  const ownsJob = job.customerId === uid || job.userId === uid;
  if (!ownsJob) throw new HttpsError('permission-denied', 'Yetki yok');

  const copy = EVENT_COPY.jobCreated;
  const notificationId = `${uid}_jobCreated_${jobId}`;
  const createdId = await createNotificationForUser(uid, 'jobCreated', {
    title: copy.title,
    body: copy.body,
    relatedJobId: jobId,
    actionRoute: copy.actionRoute,
  }, { notificationId });
  return { notificationId: createdId ?? notificationId, skipped: createdId == null };
});

export const sendTestEmailNotification = onCall(callableOptions, async (request) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli');
  }

  const uid = request.auth.uid;
  const userDoc = await db().collection('users').doc(uid).get();
  if (!userDoc.exists) {
    throw new HttpsError('not-found', 'Kullanıcı bulunamadı');
  }

  const toEmail = (userDoc.data()?.email as string | undefined)?.trim() ?? '';
  if (!toEmail) {
    throw new HttpsError('failed-precondition', 'Hesabınızda e-posta adresi bulunmuyor.');
  }

  const result = await sendEmailNotification({
    toEmail,
    subject: 'Cleanza Company | E-posta bildirim testi',
    body: 'Cleanza e-posta bildirim sistemi çalışıyor.',
  });

  return {
    status: result.status,
    errorCode: result.errorCode ?? null,
    message: result.errorMessage ?? result.providerMessage ?? null,
    toEmail,
  };
});
