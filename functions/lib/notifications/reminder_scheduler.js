"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduleReminder = scheduleReminder;
exports.scheduleOfferReceivedReminders = scheduleOfferReceivedReminders;
exports.scheduleJobCreatedReminders = scheduleJobCreatedReminders;
exports.scheduleWorkStartedReminder = scheduleWorkStartedReminder;
exports.scheduleJobCompletedReminders = scheduleJobCompletedReminders;
exports.cancelReminders = cancelReminders;
const admin = __importStar(require("firebase-admin"));
const event_catalog_1 = require("./event_catalog");
const db = () => admin.firestore();
function scheduledTimestamp(delayMinutes) {
    const date = new Date(Date.now() + delayMinutes * 60 * 1000);
    return admin.firestore.Timestamp.fromDate(date);
}
async function scheduleReminder(input) {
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
async function scheduleOfferReceivedReminders(params) {
    const groupId = `offerReceived_${params.jobId}_${params.offerId}`;
    await scheduleReminder({
        userId: params.userId,
        eventKey: 'offerReceived',
        relatedJobId: params.jobId,
        relatedOfferId: params.offerId,
        reminderGroupId: groupId,
        step: event_catalog_1.REMINDER_COPY.offerReceived_step1.step,
        delayMinutes: event_catalog_1.REMINDER_COPY.offerReceived_step1.delayMinutes,
        title: event_catalog_1.REMINDER_COPY.offerReceived_step1.title,
        body: event_catalog_1.REMINDER_COPY.offerReceived_step1.body,
        smsBody: event_catalog_1.REMINDER_COPY.offerReceived_step1.smsBody,
    });
    await scheduleReminder({
        userId: params.userId,
        eventKey: 'offerReceived',
        relatedJobId: params.jobId,
        relatedOfferId: params.offerId,
        reminderGroupId: groupId,
        step: event_catalog_1.REMINDER_COPY.offerReceived_step2.step,
        delayMinutes: event_catalog_1.REMINDER_COPY.offerReceived_step2.delayMinutes,
        title: event_catalog_1.REMINDER_COPY.offerReceived_step2.title,
        body: event_catalog_1.REMINDER_COPY.offerReceived_step2.body,
        smsBody: event_catalog_1.REMINDER_COPY.offerReceived_step2.smsBody,
    });
    await scheduleReminder({
        userId: params.userId,
        eventKey: 'offerReceived',
        relatedJobId: params.jobId,
        relatedOfferId: params.offerId,
        reminderGroupId: groupId,
        step: event_catalog_1.REMINDER_COPY.offerReceived_step3.step,
        delayMinutes: event_catalog_1.REMINDER_COPY.offerReceived_step3.delayMinutes,
        title: event_catalog_1.REMINDER_COPY.offerReceived_step3.title,
        body: event_catalog_1.REMINDER_COPY.offerReceived_step3.body,
        smsBody: event_catalog_1.REMINDER_COPY.offerReceived_step3.smsBody,
    });
}
async function scheduleJobCreatedReminders(params) {
    const groupId = `jobCreated_${params.jobId}`;
    await scheduleReminder({
        userId: params.userId,
        eventKey: 'jobCreated',
        relatedJobId: params.jobId,
        reminderGroupId: groupId,
        step: event_catalog_1.REMINDER_COPY.jobCreated_step1.step,
        delayMinutes: event_catalog_1.REMINDER_COPY.jobCreated_step1.delayMinutes,
        title: event_catalog_1.REMINDER_COPY.jobCreated_step1.title,
        body: event_catalog_1.REMINDER_COPY.jobCreated_step1.body,
    });
    await scheduleReminder({
        userId: params.userId,
        eventKey: 'jobCreated',
        relatedJobId: params.jobId,
        reminderGroupId: groupId,
        step: event_catalog_1.REMINDER_COPY.jobCreated_step2.step,
        delayMinutes: event_catalog_1.REMINDER_COPY.jobCreated_step2.delayMinutes,
        title: event_catalog_1.REMINDER_COPY.jobCreated_step2.title,
        body: event_catalog_1.REMINDER_COPY.jobCreated_step2.body,
    });
}
async function scheduleWorkStartedReminder(params) {
    const groupId = `workStarted_${params.jobId}`;
    await scheduleReminder({
        userId: params.providerId,
        eventKey: 'workProgressReminder',
        relatedJobId: params.jobId,
        reminderGroupId: groupId,
        step: event_catalog_1.REMINDER_COPY.workStarted_step1.step,
        delayMinutes: event_catalog_1.REMINDER_COPY.workStarted_step1.delayMinutes,
        title: event_catalog_1.REMINDER_COPY.workStarted_step1.title,
        body: event_catalog_1.REMINDER_COPY.workStarted_step1.body,
    });
}
async function scheduleJobCompletedReminders(params) {
    const groupId = `workCompleted_${params.jobId}`;
    await scheduleReminder({
        userId: params.customerId,
        eventKey: 'completionReminder',
        relatedJobId: params.jobId,
        reminderGroupId: groupId,
        step: event_catalog_1.REMINDER_COPY.workCompleted_step1.step,
        delayMinutes: event_catalog_1.REMINDER_COPY.workCompleted_step1.delayMinutes,
        title: event_catalog_1.REMINDER_COPY.workCompleted_step1.title,
        body: event_catalog_1.REMINDER_COPY.workCompleted_step1.body,
        smsBody: event_catalog_1.REMINDER_COPY.workCompleted_step1.smsBody,
    });
    await scheduleReminder({
        userId: params.customerId,
        eventKey: 'completionReminder',
        relatedJobId: params.jobId,
        reminderGroupId: groupId,
        step: event_catalog_1.REMINDER_COPY.workCompleted_step2.step,
        delayMinutes: event_catalog_1.REMINDER_COPY.workCompleted_step2.delayMinutes,
        title: event_catalog_1.REMINDER_COPY.workCompleted_step2.title,
        body: event_catalog_1.REMINDER_COPY.workCompleted_step2.body,
        smsBody: event_catalog_1.REMINDER_COPY.workCompleted_step2.smsBody,
    });
}
async function cancelReminders(params) {
    let query = db()
        .collection('notification_reminders')
        .where('status', '==', 'scheduled');
    if (params.reminderGroupId) {
        query = query.where('reminderGroupId', '==', params.reminderGroupId);
    }
    else if (params.relatedJobId) {
        query = query.where('relatedJobId', '==', params.relatedJobId);
    }
    else {
        return;
    }
    const snapshot = await query.limit(100).get();
    if (snapshot.empty)
        return;
    const batch = db().batch();
    for (const doc of snapshot.docs) {
        if (params.relatedOfferId) {
            const data = doc.data();
            if (data.relatedOfferId && data.relatedOfferId !== params.relatedOfferId)
                continue;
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
