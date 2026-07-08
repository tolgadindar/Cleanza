"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.completeMockJobPayment = void 0;
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const notification_engine_1 = require("../notifications/notification_engine");
const db = () => (0, admin_sdk_1.adminFirestore)();
function isMockPaymentJob(job) {
    return (job.isMockPayment === true ||
        String(job.paymentStatus ?? '') === 'mock_paid' ||
        String(job.paymentProvider ?? '') === 'mock');
}
async function assertCanCompleteMockJob(request, job) {
    const uid = request.auth?.uid;
    if (!uid) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    }
    const customerId = String(job.customerId ?? job.userId ?? '');
    const providerId = String(job.acceptedProviderId ?? job.providerId ?? '');
    if (customerId === uid || providerId === uid) {
        return;
    }
    const staffDoc = await db().collection('staff').doc(uid).get();
    if (staffDoc.exists) {
        const data = staffDoc.data();
        const role = String(data.role ?? '').toLowerCase();
        if ((role === 'admin' || role === 'owner' || role === 'super_admin') &&
            (data.isActive === true || data.active === true || data.status === 'active')) {
            return;
        }
    }
    throw new https_1.HttpsError('permission-denied', 'Bu işlem için yetkiniz yok');
}
exports.completeMockJobPayment = (0, https_1.onCall)(async (request) => {
    const jobId = String(request.data?.jobId ?? '').trim();
    if (!jobId) {
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists) {
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    }
    const job = jobSnap.data();
    await assertCanCompleteMockJob(request, job);
    if (!isMockPaymentJob(job)) {
        throw new https_1.HttpsError('failed-precondition', 'Bu işlem yalnızca test ödemeli işler için kullanılabilir');
    }
    const status = String(job.status ?? '').trim();
    if (status !== 'otp_pending' &&
        status !== 'work_completed_waiting_otp' &&
        status !== 'work_completed' &&
        status !== 'completed') {
        throw new https_1.HttpsError('failed-precondition', 'İş bu aşamada test ödeme ile tamamlanamaz');
    }
    const providerId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
    const workflow = job.workflow ?? {};
    await jobRef.set({
        status: 'completed',
        paymentReleaseStatus: 'mock_released',
        payoutStatus: 'mock_completed',
        paymentStage: 'released',
        completedDate: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        completedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        lastStatusAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        workflow: {
            ...workflow,
            completedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            mockPaymentReleasedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        },
    }, { merge: true });
    if (providerId) {
        const lockPayload = {
            activeJobId: (0, admin_sdk_1.adminFieldValue)().delete(),
            isLockedByActiveJob: false,
            lockReason: (0, admin_sdk_1.adminFieldValue)().delete(),
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        };
        await db().collection('users').doc(providerId).set(lockPayload, { merge: true });
        await db().collection('providers').doc(providerId).set(lockPayload, { merge: true });
        await (0, notification_engine_1.createNotificationForUser)(providerId, 'jobStatusChanged', {
            relatedJobId: jobId,
            title: 'İş tamamlandı',
            body: 'İş tamamlandı. Yeni işler için müsait durumdasınız.',
            actionRoute: '/provider_home',
        }).catch((error) => {
            console.error('MOCK_JOB_COMPLETE_NOTIFY_FAILED', { jobId, providerId, error });
        });
    }
    console.log('MOCK_JOB_PAYMENT_COMPLETED', { jobId, providerId });
    return {
        ok: true,
        jobId,
        status: 'completed',
        paymentReleaseStatus: 'mock_released',
        payoutStatus: 'mock_completed',
    };
});
