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
exports.createInAppNotification = void 0;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const notification_engine_1 = require("./notification_engine");
const db = () => admin.firestore();
const JOB_CREATED_COPY = {
    title: 'İş talebiniz oluşturuldu',
    body: 'İş talebiniz başarıyla oluşturuldu. Uygun ustalara iletilecek.',
};
/**
 * Authenticated fallback when client-side Firestore create is blocked by rules.
 * Uses Admin SDK via notification_engine (respects user channel preferences).
 */
exports.createInAppNotification = (0, https_1.onCall)(async (request) => {
    if (!request.auth?.uid) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    }
    const uid = request.auth.uid;
    const eventKey = request.data?.eventKey;
    const jobId = request.data?.jobId;
    if (eventKey !== 'jobCreated' || !jobId || typeof jobId !== 'string') {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz bildirim isteği');
    }
    const jobDoc = await db().collection('jobs').doc(jobId).get();
    if (!jobDoc.exists) {
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    }
    const job = jobDoc.data() ?? {};
    const ownsJob = job.customerId === uid || (typeof job.userId === 'string' && job.userId === uid);
    if (!ownsJob) {
        throw new https_1.HttpsError('permission-denied', 'Bu iş için bildirim oluşturulamaz');
    }
    console.log('NOTIFICATION_IN_APP_CREATE_STARTED', { uid, eventKey, jobId, via: 'callable' });
    const notificationId = await (0, notification_engine_1.createNotificationForUser)(uid, 'jobCreated', {
        title: JOB_CREATED_COPY.title,
        body: JOB_CREATED_COPY.body,
        relatedJobId: jobId,
        actionRoute: '/job_detail',
    }, { notificationId: `${uid}_jobCreated_${jobId}` });
    if (!notificationId) {
        console.log('NOTIFICATION_SKIPPED_BY_USER_PREFERENCE', { uid, eventKey, via: 'callable' });
        return { notificationId: null, skipped: true };
    }
    console.log('NOTIFICATION_IN_APP_CREATE_SUCCESS', { notificationId, uid, jobId, via: 'callable' });
    return { notificationId, skipped: false };
});
