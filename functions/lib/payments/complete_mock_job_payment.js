"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.completeMockJobPayment = void 0;
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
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
/**
 * Phase 10: mock payment *release* helper only.
 * Closure / OTP must go through confirmJobOtp — this callable does not
 * invent job completion from otp_pending.
 */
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
    // Ürün + montaj siparişi kendi akışıyla (montaj fotoğrafı + kod / 3 gün)
    // tamamlanır; bu kestirme yol onu atlayamaz.
    if (String(job.jobKind ?? '') === 'product_install') {
        throw new https_1.HttpsError('failed-precondition', 'Ürün siparişi bu yolla tamamlanamaz.');
    }
    const status = String(job.status ?? '').trim();
    if (status === 'completed') {
        if (String(job.paymentReleaseStatus ?? '') === 'mock_released') {
            return {
                ok: true,
                jobId,
                status: 'completed',
                paymentReleaseStatus: 'mock_released',
                payoutStatus: job.payoutStatus ?? 'mock_completed',
                idempotent: true,
            };
        }
        // Already closed via OTP — backfill mock release fields only.
        const workflow = job.workflow ?? {};
        const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
        await jobRef.set({
            paymentReleaseStatus: 'mock_released',
            payoutStatus: 'mock_completed',
            paymentStage: 'released',
            updatedAt: ts,
            workflow: {
                ...workflow,
                mockPaymentReleasedAt: ts,
            },
        }, { merge: true });
        return {
            ok: true,
            jobId,
            status: 'completed',
            paymentReleaseStatus: 'mock_released',
            payoutStatus: 'mock_completed',
            idempotent: false,
        };
    }
    throw new https_1.HttpsError('failed-precondition', 'OTP onayı confirmJobOtp çağrısı ile yapılmalıdır.', { code: 'USE_CONFIRM_JOB_OTP' });
});
