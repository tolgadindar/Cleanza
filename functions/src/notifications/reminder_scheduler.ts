import * as admin from 'firebase-admin';
import { REMINDER_COPY } from './event_catalog';
import { NotificationEventKey } from './notification_types';

const db = () => admin.firestore();

export type ReminderScheduleInput = {
  userId: string;
  eventKey: NotificationEventKey;
  relatedJobId?: string;
  relatedOfferId?: string;
  reminderGroupId: string;
  step: number;
  delayMinutes: number;
  title: string;
  body: string;
  smsBody?: string;
};

function scheduledTimestamp(delayMinutes: number): admin.firestore.Timestamp {
  const date = new Date(Date.now() + delayMinutes * 60 * 1000);
  return admin.firestore.Timestamp.fromDate(date);
}

export async function scheduleReminder(input: ReminderScheduleInput): Promise<string | null> {
  const scheduledFor = scheduledTimestamp(input.delayMinutes);
  const ref = db().collection('notification_reminders').doc();
  await ref.set({
    userId: input.userId,
    eventKey: input.eventKey,
    relatedJobId: input.relatedJobId ?? null,
    relatedOfferId: input.relatedOfferId ?? null,
    reminderGroupId: input.reminderGroupId,
    step: input.step,
    status: 'scheduled',
    title: input.title,
    body: input.body,
    smsBody: input.smsBody ?? null,
    scheduledFor,
    sentAt: null,
    cancelledAt: null,
    cancelReason: null,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  console.log('REMINDER_SCHEDULED', {
    reminderId: ref.id,
    userId: input.userId,
    eventKey: input.eventKey,
    step: input.step,
    reminderGroupId: input.reminderGroupId,
  });
  return ref.id;
}

export async function scheduleOfferReceivedReminders(params: {
  userId: string;
  jobId: string;
  offerId: string;
}) {
  const groupId = `offerReceived_${params.jobId}_${params.offerId}`;
  await scheduleReminder({
    userId: params.userId,
    eventKey: 'offerReceived',
    relatedJobId: params.jobId,
    relatedOfferId: params.offerId,
    reminderGroupId: groupId,
    step: REMINDER_COPY.offerReceived_step1.step,
    delayMinutes: REMINDER_COPY.offerReceived_step1.delayMinutes,
    title: REMINDER_COPY.offerReceived_step1.title,
    body: REMINDER_COPY.offerReceived_step1.body,
    smsBody: REMINDER_COPY.offerReceived_step1.smsBody,
  });
  await scheduleReminder({
    userId: params.userId,
    eventKey: 'offerReceived',
    relatedJobId: params.jobId,
    relatedOfferId: params.offerId,
    reminderGroupId: groupId,
    step: REMINDER_COPY.offerReceived_step2.step,
    delayMinutes: REMINDER_COPY.offerReceived_step2.delayMinutes,
    title: REMINDER_COPY.offerReceived_step2.title,
    body: REMINDER_COPY.offerReceived_step2.body,
    smsBody: REMINDER_COPY.offerReceived_step2.smsBody,
  });
  await scheduleReminder({
    userId: params.userId,
    eventKey: 'offerReceived',
    relatedJobId: params.jobId,
    relatedOfferId: params.offerId,
    reminderGroupId: groupId,
    step: REMINDER_COPY.offerReceived_step3.step,
    delayMinutes: REMINDER_COPY.offerReceived_step3.delayMinutes,
    title: REMINDER_COPY.offerReceived_step3.title,
    body: REMINDER_COPY.offerReceived_step3.body,
    smsBody: REMINDER_COPY.offerReceived_step3.smsBody,
  });
}

export async function scheduleJobCreatedReminders(params: {
  userId: string;
  jobId: string;
}) {
  const groupId = `jobCreated_${params.jobId}`;
  await scheduleReminder({
    userId: params.userId,
    eventKey: 'jobCreated',
    relatedJobId: params.jobId,
    reminderGroupId: groupId,
    step: REMINDER_COPY.jobCreated_step1.step,
    delayMinutes: REMINDER_COPY.jobCreated_step1.delayMinutes,
    title: REMINDER_COPY.jobCreated_step1.title,
    body: REMINDER_COPY.jobCreated_step1.body,
  });
  await scheduleReminder({
    userId: params.userId,
    eventKey: 'jobCreated',
    relatedJobId: params.jobId,
    reminderGroupId: groupId,
    step: REMINDER_COPY.jobCreated_step2.step,
    delayMinutes: REMINDER_COPY.jobCreated_step2.delayMinutes,
    title: REMINDER_COPY.jobCreated_step2.title,
    body: REMINDER_COPY.jobCreated_step2.body,
  });
}

export async function scheduleWorkStartedReminder(params: {
  providerId: string;
  jobId: string;
}) {
  const groupId = `workStarted_${params.jobId}`;
  await scheduleReminder({
    userId: params.providerId,
    eventKey: 'workProgressReminder',
    relatedJobId: params.jobId,
    reminderGroupId: groupId,
    step: REMINDER_COPY.workStarted_step1.step,
    delayMinutes: REMINDER_COPY.workStarted_step1.delayMinutes,
    title: REMINDER_COPY.workStarted_step1.title,
    body: REMINDER_COPY.workStarted_step1.body,
  });
}

export async function scheduleJobCompletedReminders(params: {
  customerId: string;
  jobId: string;
}) {
  const groupId = `workCompleted_${params.jobId}`;
  await scheduleReminder({
    userId: params.customerId,
    eventKey: 'completionReminder',
    relatedJobId: params.jobId,
    reminderGroupId: groupId,
    step: REMINDER_COPY.workCompleted_step1.step,
    delayMinutes: REMINDER_COPY.workCompleted_step1.delayMinutes,
    title: REMINDER_COPY.workCompleted_step1.title,
    body: REMINDER_COPY.workCompleted_step1.body,
    smsBody: REMINDER_COPY.workCompleted_step1.smsBody,
  });
  await scheduleReminder({
    userId: params.customerId,
    eventKey: 'completionReminder',
    relatedJobId: params.jobId,
    reminderGroupId: groupId,
    step: REMINDER_COPY.workCompleted_step2.step,
    delayMinutes: REMINDER_COPY.workCompleted_step2.delayMinutes,
    title: REMINDER_COPY.workCompleted_step2.title,
    body: REMINDER_COPY.workCompleted_step2.body,
    smsBody: REMINDER_COPY.workCompleted_step2.smsBody,
  });
}

export async function cancelReminders(params: {
  reminderGroupId?: string;
  relatedJobId?: string;
  relatedOfferId?: string;
  reason: string;
}) {
  let query: FirebaseFirestore.Query = db()
    .collection('notification_reminders')
    .where('status', '==', 'scheduled');

  if (params.reminderGroupId) {
    query = query.where('reminderGroupId', '==', params.reminderGroupId);
  } else if (params.relatedJobId) {
    query = query.where('relatedJobId', '==', params.relatedJobId);
  } else {
    return;
  }

  const snapshot = await query.limit(100).get();
  if (snapshot.empty) return;

  const batch = db().batch();
  for (const doc of snapshot.docs) {
    if (params.relatedOfferId) {
      const data = doc.data();
      if (data.relatedOfferId && data.relatedOfferId !== params.relatedOfferId) continue;
    }
    batch.update(doc.ref, {
      status: 'cancelled',
      cancelledAt: admin.firestore.FieldValue.serverTimestamp(),
      cancelReason: params.reason,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  }
  await batch.commit();
  console.log('REMINDER_CANCELLED', params);
}
