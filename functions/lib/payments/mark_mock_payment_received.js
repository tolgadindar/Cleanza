"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.markMockPaymentReceived = void 0;
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const panel_admin_auth_1 = require("../test_accounts/panel_admin_auth");
const notification_engine_1 = require("../notifications/notification_engine");
const db = () => (0, admin_sdk_1.adminFirestore)();
function parseTruthy(value) {
    if (value === true)
        return true;
    if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        return normalized === 'true' || normalized === '1';
    }
    return false;
}
async function isActiveAdminOrOwner(uid, email) {
    const adminDoc = await db().collection('admins').doc(uid).get();
    if (adminDoc.exists) {
        const data = adminDoc.data();
        const role = String(data.role ?? '').toLowerCase();
        if ((role === 'admin' || role === 'owner') && parseTruthy(data.isActive)) {
            return true;
        }
    }
    const staffDoc = await db().collection('staff').doc(uid).get();
    if (staffDoc.exists) {
        const data = staffDoc.data();
        const role = String(data.role ?? '').toLowerCase();
        if ((role === 'admin' || role === 'owner' || role === 'super_admin') &&
            (parseTruthy(data.isActive) || parseTruthy(data.active) || data.status === 'active')) {
            return true;
        }
    }
    if (email && (0, panel_admin_auth_1.isSimpleTestEmail)(email)) {
        return false;
    }
    return false;
}
async function assertCanMarkMockPayment(request, jobData) {
    const uid = request.auth?.uid;
    if (!uid) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    }
    const email = request.auth?.token?.email?.toLowerCase();
    if (await isActiveAdminOrOwner(uid, email)) {
        return;
    }
    const customerId = String(jobData.customerId ?? jobData.userId ?? '');
    if (customerId !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu iş için yetkiniz yok');
    }
    const userDoc = await db().collection('users').doc(uid).get();
    const userData = userDoc.data();
    const isTestAccount = parseTruthy(userData?.isTestAccount) ||
        (email != null && (0, panel_admin_auth_1.isSimpleTestEmail)(email));
    if (!isTestAccount) {
        throw new https_1.HttpsError('permission-denied', 'Test ödemesi yalnızca test hesapları için kullanılabilir');
    }
}
exports.markMockPaymentReceived = (0, https_1.onCall)(async (request) => {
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
    await assertCanMarkMockPayment(request, job);
    const status = String(job.status ?? '').trim();
    if (status !== 'payment_pending') {
        throw new https_1.HttpsError('failed-precondition', 'Test ödemesi yalnızca ödeme bekleyen işler için kullanılabilir');
    }
    const paymentStatus = String(job.paymentStatus ?? '').trim().toLowerCase();
    if (paymentStatus !== 'pending' && paymentStatus !== 'not_paid' && paymentStatus !== 'odeme_alinmadi') {
        throw new https_1.HttpsError('failed-precondition', 'Test ödemesi yalnızca bekleyen ödeme durumunda kullanılabilir');
    }
    const acceptedOfferId = String(job.acceptedOfferId ?? '').trim();
    const acceptedProviderId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
    if (!acceptedOfferId || !acceptedProviderId) {
        throw new https_1.HttpsError('failed-precondition', 'Kabul edilmiş teklif veya usta bulunamadı');
    }
    await jobRef.update({
        status: 'payment_received',
        paymentStatus: 'mock_paid',
        paymentProvider: 'mock',
        isMockPayment: true,
        mockPaymentConfirmedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        paymentStage: 'inProgress',
        addressLocked: false,
        fullAddressHidden: false,
        addressHiddenUntilPayment: false,
        isPaid: true,
        paidAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        lastStatusAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    const lockPayload = {
        activeJobId: jobId,
        isLockedByActiveJob: true,
        lockReason: 'payment_received_active_job',
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    await db().collection('users').doc(acceptedProviderId).set(lockPayload, { merge: true });
    await db().collection('providers').doc(acceptedProviderId).set(lockPayload, { merge: true });
    await (0, notification_engine_1.createNotificationForUser)(acceptedProviderId, 'paymentStatus', {
        relatedJobId: jobId,
        title: 'Ödeme alındı',
        body: 'Ödeme alındı. İş akışına başlayabilirsiniz.',
        actionRoute: '/provider_job_detail',
    }).catch((error) => {
        console.error('MOCK_PAYMENT_NOTIFY_FAILED', { jobId, acceptedProviderId, error });
    });
    console.log('MOCK_PAYMENT_CONFIRMED', { jobId, acceptedProviderId, acceptedOfferId });
    return { ok: true, jobId, status: 'payment_received', paymentStatus: 'mock_paid' };
});
