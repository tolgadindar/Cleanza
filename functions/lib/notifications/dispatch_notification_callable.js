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
exports.sendTestEmailNotification = exports.createInAppNotification = exports.cancelNotificationReminders = exports.dispatchNotification = void 0;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const event_catalog_1 = require("./event_catalog");
const email_provider_1 = require("./email_provider");
const notification_engine_1 = require("./notification_engine");
const notification_triggers_helpers_1 = require("./notification_triggers_helpers");
const notification_secrets_1 = require("./notification_secrets");
const callableOptions = { secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] };
const db = () => admin.firestore();
async function resolveCustomerId(jobId) {
    const jobDoc = await db().collection('jobs').doc(jobId).get();
    if (!jobDoc.exists)
        return null;
    const job = jobDoc.data() ?? {};
    return job.customerId ?? job.userId ?? null;
}
exports.dispatchNotification = (0, https_1.onCall)(callableOptions, async (request) => {
    if (!request.auth?.uid) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    }
    const callerUid = request.auth.uid;
    const eventKey = request.data?.eventKey;
    const jobId = request.data?.jobId;
    const offerId = request.data?.offerId;
    const chatId = request.data?.chatId;
    const targetUserId = request.data?.targetUserId;
    if (!eventKey) {
        throw new https_1.HttpsError('invalid-argument', 'eventKey gerekli');
    }
    console.log('NOTIFICATION_ENGINE_STARTED', { callerUid, eventKey, jobId, offerId });
    switch (eventKey) {
        case 'offerReceived': {
            if (!offerId)
                throw new https_1.HttpsError('invalid-argument', 'offerId gerekli');
            const offerDoc = await db().collection('offers').doc(offerId).get();
            if (!offerDoc.exists)
                throw new https_1.HttpsError('not-found', 'Teklif bulunamadı');
            const offer = offerDoc.data() ?? {};
            if (offer.providerId !== callerUid) {
                throw new https_1.HttpsError('permission-denied', 'Bu teklif için yetkiniz yok');
            }
            const resolvedJobId = offer.jobId ?? jobId;
            if (!resolvedJobId)
                throw new https_1.HttpsError('invalid-argument', 'jobId gerekli');
            const customerId = offer.customerId ?? (await resolveCustomerId(resolvedJobId));
            if (!customerId)
                throw new https_1.HttpsError('not-found', 'Müşteri bulunamadı');
            // Same sender as onOfferCreated: whichever runs first writes the one notification.
            const notificationId = `${customerId}_offerReceived_${offerId}`;
            const jobSnap = await db().collection('jobs').doc(resolvedJobId).get();
            const createdId = await (0, notification_triggers_helpers_1.notifyOfferReceived)({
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
                throw new https_1.HttpsError('invalid-argument', 'offerId ve jobId gerekli');
            }
            const jobDoc = await db().collection('jobs').doc(jobId).get();
            if (!jobDoc.exists)
                throw new https_1.HttpsError('not-found', 'İş bulunamadı');
            const job = jobDoc.data() ?? {};
            const customerId = job.customerId ?? job.userId;
            if (customerId !== callerUid) {
                throw new https_1.HttpsError('permission-denied', 'Bu işlem için yetkiniz yok');
            }
            const providerId = job.providerId ?? targetUserId;
            if (!providerId)
                throw new https_1.HttpsError('not-found', 'Usta bulunamadı');
            await (0, notification_engine_1.cancelReminders)({
                reminderGroupId: `offerReceived_${jobId}_${offerId}`,
                reason: 'offer_accepted',
            }).catch(() => undefined);
            const copy = event_catalog_1.EVENT_COPY.offerAccepted;
            const notificationId = await (0, notification_engine_1.createNotificationForUser)(providerId, 'offerAccepted', {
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
                throw new https_1.HttpsError('invalid-argument', 'targetUserId ve chatId gerekli');
            }
            const copy = event_catalog_1.EVENT_COPY.messageReceived;
            const notificationId = await (0, notification_engine_1.createNotificationForUser)(targetUserId, 'messageReceived', {
                title: copy.title,
                body: copy.body,
                relatedChatId: chatId,
                actionRoute: copy.actionRoute,
            });
            return { notificationId, targetUserId };
        }
        default:
            throw new https_1.HttpsError('invalid-argument', 'Desteklenmeyen eventKey');
    }
});
exports.cancelNotificationReminders = (0, https_1.onCall)(callableOptions, async (request) => {
    if (!request.auth?.uid) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    }
    const callerUid = request.auth.uid;
    const jobId = request.data?.jobId;
    const offerId = request.data?.offerId;
    const reminderGroupId = request.data?.reminderGroupId;
    const reason = request.data?.reason ?? 'user_action';
    if (!jobId && !reminderGroupId) {
        throw new https_1.HttpsError('invalid-argument', 'jobId veya reminderGroupId gerekli');
    }
    if (jobId) {
        const jobDoc = await db().collection('jobs').doc(jobId).get();
        if (!jobDoc.exists)
            throw new https_1.HttpsError('not-found', 'İş bulunamadı');
        const job = jobDoc.data() ?? {};
        const customerId = job.customerId ?? job.userId;
        if (customerId !== callerUid) {
            throw new https_1.HttpsError('permission-denied', 'Bu işlem için yetkiniz yok');
        }
    }
    await (0, notification_engine_1.cancelReminders)({
        reminderGroupId,
        relatedJobId: jobId,
        relatedOfferId: offerId,
        reason,
    });
    return { cancelled: true };
});
exports.createInAppNotification = (0, https_1.onCall)(callableOptions, async (request) => {
    if (!request.auth?.uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const uid = request.auth.uid;
    const jobId = request.data?.jobId;
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli');
    const jobDoc = await db().collection('jobs').doc(jobId).get();
    if (!jobDoc.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobDoc.data() ?? {};
    const ownsJob = job.customerId === uid || job.userId === uid;
    if (!ownsJob)
        throw new https_1.HttpsError('permission-denied', 'Yetki yok');
    const copy = event_catalog_1.EVENT_COPY.jobCreated;
    const notificationId = `${uid}_jobCreated_${jobId}`;
    const createdId = await (0, notification_engine_1.createNotificationForUser)(uid, 'jobCreated', {
        title: copy.title,
        body: copy.body,
        relatedJobId: jobId,
        actionRoute: copy.actionRoute,
    }, { notificationId });
    return { notificationId: createdId ?? notificationId, skipped: createdId == null };
});
exports.sendTestEmailNotification = (0, https_1.onCall)(callableOptions, async (request) => {
    if (!request.auth?.uid) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    }
    const uid = request.auth.uid;
    const userDoc = await db().collection('users').doc(uid).get();
    if (!userDoc.exists) {
        throw new https_1.HttpsError('not-found', 'Kullanıcı bulunamadı');
    }
    const toEmail = userDoc.data()?.email?.trim() ?? '';
    if (!toEmail) {
        throw new https_1.HttpsError('failed-precondition', 'Hesabınızda e-posta adresi bulunmuyor.');
    }
    const result = await (0, email_provider_1.sendEmailNotification)({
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
