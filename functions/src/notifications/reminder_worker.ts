import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { createNotificationForUser } from './notification_engine';
import { NOTIFICATION_CHANNEL_SECRETS } from './notification_secrets';

const db = () => admin.firestore();

export const processNotificationReminders = onSchedule(
  {
    schedule: 'every 5 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [...NOTIFICATION_CHANNEL_SECRETS],
  },
  async () => {
    const now = admin.firestore.Timestamp.now();
    const snapshot = await db()
      .collection('notification_reminders')
      .where('status', '==', 'scheduled')
      .where('scheduledFor', '<=', now)
      .limit(50)
      .get();

    for (const doc of snapshot.docs) {
      const data = doc.data();
      const userId = data.userId as string;
      const eventKey = data.eventKey as string;
      const relatedJobId = data.relatedJobId as string | undefined;
      const relatedOfferId = data.relatedOfferId as string | undefined;

      try {
        if (relatedOfferId && relatedJobId) {
          const offerDoc = await db().collection('offers').doc(relatedOfferId).get();
          const offer = offerDoc.data() ?? {};
          if (offer.viewedByCustomerAt) {
            await doc.ref.update({
              status: 'skipped',
              cancelReason: 'offer_already_viewed',
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            console.log('REMINDER_SKIPPED_ALREADY_VIEWED', { reminderId: doc.id });
            continue;
          }

          const jobDoc = await db().collection('jobs').doc(relatedJobId).get();
          const job = jobDoc.data() ?? {};
          if (job.offerStatus === 'offerAccepted' || job.acceptedOfferId) {
            await doc.ref.update({
              status: 'skipped',
              cancelReason: 'offer_already_accepted',
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            console.log('REMINDER_SKIPPED_ALREADY_ACCEPTED', { reminderId: doc.id });
            continue;
          }
        }

        if (relatedJobId && !relatedOfferId && eventKey === 'workProgressReminder') {
          const jobDoc = await db().collection('jobs').doc(relatedJobId).get();
          const job = jobDoc.data() ?? {};
          const workflow = (job.workflow as Record<string, unknown>) ?? {};
          const evidenceComplete =
            (workflow.beforeMediaCompleted === true && workflow.afterMediaCompleted === true) ||
            (job.hasBeforeEvidence === true && job.hasAfterEvidence === true);
          if (job.status !== 'work_started' || evidenceComplete) {
            await doc.ref.update({
              status: 'skipped',
              cancelReason: evidenceComplete ? 'evidence_already_uploaded' : 'job_progressed',
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            console.log('REMINDER_SKIPPED_WORK_PROGRESS', { reminderId: doc.id });
            continue;
          }
        }

        if (relatedJobId && !relatedOfferId && eventKey === 'completionReminder') {
          const jobDoc = await db().collection('jobs').doc(relatedJobId).get();
          const job = jobDoc.data() ?? {};
          if (job.status !== 'work_completed') {
            await doc.ref.update({
              status: 'skipped',
              cancelReason: 'job_already_confirmed_or_progressed',
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            console.log('REMINDER_SKIPPED_COMPLETION', { reminderId: doc.id });
            continue;
          }
        }

        const notificationId = await createNotificationForUser(
          userId,
          eventKey as any,
          {
            title: data.title as string,
            body: data.body as string,
            relatedJobId,
            relatedOfferId,
            // The usta's own reminders open the usta's job screen.
            actionRoute: eventKey === 'workProgressReminder' ? '/provider_job_detail' : '/job_detail',
          },
          {
            smsOverride: data.smsBody as string | undefined,
            reminderGroupId: data.reminderGroupId as string | undefined,
            reminderStep: data.step as number | undefined,
          },
        );

        if (notificationId) {
          await doc.ref.update({
            status: 'sent',
            sentAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          });
          console.log('REMINDER_SENT', { reminderId: doc.id, notificationId });
        } else {
          await doc.ref.update({
            status: 'skipped',
            cancelReason: 'user_preference_disabled',
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          });
        }
      } catch (error) {
        console.log('REMINDER_FAILED', { reminderId: doc.id, error });
        await doc.ref.update({
          status: 'failed',
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      }
    }
  },
);
