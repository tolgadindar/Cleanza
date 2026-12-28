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
exports.processNotificationReminders = void 0;
const admin = __importStar(require("firebase-admin"));
const scheduler_1 = require("firebase-functions/v2/scheduler");
const notification_engine_1 = require("./notification_engine");
const notification_secrets_1 = require("./notification_secrets");
const db = () => admin.firestore();
exports.processNotificationReminders = (0, scheduler_1.onSchedule)({
    schedule: 'every 5 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS],
}, async () => {
    const now = admin.firestore.Timestamp.now();
    const snapshot = await db()
        .collection('notification_reminders')
        .where('status', '==', 'scheduled')
        .where('scheduledFor', '<=', now)
        .limit(50)
        .get();
    for (const doc of snapshot.docs) {
        const data = doc.data();
        const userId = data.userId;
        const eventKey = data.eventKey;
        const relatedJobId = data.relatedJobId;
        const relatedOfferId = data.relatedOfferId;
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
                const workflow = job.workflow ?? {};
                const evidenceComplete = (workflow.beforeMediaCompleted === true && workflow.afterMediaCompleted === true) ||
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
            const notificationId = await (0, notification_engine_1.createNotificationForUser)(userId, eventKey, {
                title: data.title,
                body: data.body,
                relatedJobId,
                relatedOfferId,
                // The usta's own reminders open the usta's job screen.
                actionRoute: eventKey === 'workProgressReminder' ? '/provider_job_detail' : '/job_detail',
            }, {
                smsOverride: data.smsBody,
                reminderGroupId: data.reminderGroupId,
                reminderStep: data.step,
            });
            if (notificationId) {
                await doc.ref.update({
                    status: 'sent',
                    sentAt: admin.firestore.FieldValue.serverTimestamp(),
                    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                });
                console.log('REMINDER_SENT', { reminderId: doc.id, notificationId });
            }
            else {
                await doc.ref.update({
                    status: 'skipped',
                    cancelReason: 'user_preference_disabled',
                    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                });
            }
        }
        catch (error) {
            console.log('REMINDER_FAILED', { reminderId: doc.id, error });
            await doc.ref.update({
                status: 'failed',
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
        }
    }
});
