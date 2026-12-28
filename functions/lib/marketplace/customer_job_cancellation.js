"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reconcileCustomerActiveFlow = exports.cancelCustomerJob = void 0;
exports.cancelCustomerJobHandler = cancelCustomerJobHandler;
exports.reconcileCustomerActiveFlowHandler = reconcileCustomerActiveFlowHandler;
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const customer_open_jobs_policy_1 = require("./customer_open_jobs_policy");
const customer_active_flow_1 = require("./customer_active_flow");
const provider_job_lock_1 = require("./provider_job_lock");
const db = () => (0, admin_sdk_1.adminFirestore)();
const CUSTOMER_CANCELLABLE = new Set([
    'waiting_offers',
    'offer_received',
    'ready_for_offers',
    'offer_waiting',
    'payment_pending',
    'offer_accepted',
    'discovery_request_open',
    'discovery_required',
    'discovery_payment_pending',
    'pending_phone_verification',
    'project_review_required',
    'waiting_dependency',
    'workplan_waiting_customer_approval',
    'workplan_waiting_first_job_approval',
    'execution_model_selection_pending',
    'waiting_customer_publish_approval',
    'catalog_mapping_required',
    'draft_waiting_customer_approval',
    'draft_waiting_execution_model',
    'workplan_revision_requested',
    'discovery_assignment_pending',
    'discovery_report_submitted',
    'team_offer_waiting',
    'implementation_workplan_active',
    'open',
    'pending',
    'waiting_provider',
    'draft',
]);
const CUSTOMER_CANCEL_REVIEW = new Set([
    'discovery_paid_assigned',
    'discovery_scheduled',
    'discovery_operator_on_the_way',
    'discovery_operator_arrived',
    'discovery_in_progress',
    'provider_on_the_way',
    'provider_arrived',
    'work_started',
    'payment_received',
]);
function normalizeStatus(raw) {
    return String(raw ?? '').trim().toLowerCase();
}
function isTerminalStatus(status) {
    return customer_open_jobs_policy_1.CUSTOMER_JOB_TERMINAL_STATUSES.has(status) ||
        status === 'customer_cancelled' ||
        status === 'customer_cancel_requested' ||
        status === 'discovery_cancelled' ||
        status === 'project_completed' ||
        status === 'provider_cancelled' ||
        status === 'rejected';
}
function assertAuth(request) {
    const uid = request.auth?.uid?.trim();
    if (!uid) {
        throw new https_1.HttpsError('unauthenticated', 'Oturum açmanız gerekiyor.');
    }
    return uid;
}
/**
 * P1: cancellation events previously only went to console.log (Cloud Logging,
 * not queryable per-job/per-customer from the app). Mirrors the job_task_logs
 * write already used by confirm_job_otp.ts so support/CRM can pull a job's or
 * customer's cancellation history without a log search.
 */
async function writeCancellationTaskLog(params) {
    await db()
        .collection('job_task_logs')
        .add({
        jobId: params.jobId,
        customerId: params.customerId,
        event: params.event,
        message: params.message,
        previousStatus: params.previousStatus,
        cancelReason: params.cancelReason || null,
        cancellationReasonCode: params.cancellationReasonCode || null,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    })
        .catch((error) => {
        console.error('CUSTOMER_JOB_CANCEL_TASKLOG_FAILED', { jobId: params.jobId, error });
    });
}
/**
 * Writes the new status only if nobody (usta, staff, a payment that just
 * arrived) moved the job since it was read; otherwise the customer retries.
 */
async function updateJobIfUnchanged(jobRef, expectedStatus, patch) {
    await db().runTransaction(async (tx) => {
        const fresh = await tx.get(jobRef);
        if (normalizeStatus(fresh.data()?.status) !== expectedStatus) {
            throw new https_1.HttpsError('aborted', 'İşin durumu az önce değişti. Sayfayı yenileyip tekrar deneyin.');
        }
        tx.update(jobRef, patch);
    });
}
/** Also the accepted offer: the usta must not keep seeing a won job. */
async function closeOpenOffers(jobId) {
    const snap = await db()
        .collection('offers')
        .where('jobId', '==', jobId)
        .where('status', 'in', ['pending', 'accepted'])
        .get();
    if (snap.empty)
        return;
    const batch = db().batch();
    for (const doc of snap.docs) {
        batch.update(doc.ref, {
            status: 'withdrawn',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
    }
    await batch.commit();
}
async function cancelCustomerJobHandler(request) {
    const uid = assertAuth(request);
    const data = (request.data ?? {});
    const jobId = String(data.jobId ?? '').trim();
    if (!jobId) {
        throw new https_1.HttpsError('invalid-argument', 'İş kimliği gerekli.');
    }
    const cancelReason = String(data.cancelReason ?? data.cancellationReasonText ?? '').trim();
    const cancellationReasonCode = String(data.cancellationReasonCode ?? '').trim();
    const requestReview = data.requestReview === true;
    console.log('CUSTOMER_JOB_CANCEL_CALL_STARTED', { jobId, requestReview });
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists) {
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    }
    const job = (jobSnap.data() ?? {});
    const customerId = String(job.customerId ?? '').trim();
    if (customerId !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu işlem için yetkiniz yok.');
    }
    // Ürün + montaj siparişi iadeli kendi iptal yolunu kullanır
    // (cancelProductOrder); burada iptal edilirse ödeme iadesiz kalırdı.
    if (String(job.jobKind ?? '') === 'product_install') {
        throw new https_1.HttpsError('failed-precondition', 'Ürün siparişi Siparişlerim ekranından iptal edilir.');
    }
    const previousStatus = normalizeStatus(job.status);
    if (isTerminalStatus(previousStatus)) {
        console.log('CUSTOMER_JOB_CANCEL_SUCCESS', { jobId, idempotent: true });
        await (0, customer_active_flow_1.releaseCustomerActiveFlow)(customerId, { onlyIfJobId: jobId });
        return { success: true, jobId, idempotent: true, status: previousStatus };
    }
    if (requestReview) {
        if (!CUSTOMER_CANCEL_REVIEW.has(previousStatus)) {
            throw new https_1.HttpsError('failed-precondition', 'Bu aşamada iptal talebi oluşturulamaz.');
        }
        await updateJobIfUnchanged(jobRef, previousStatus, {
            status: 'customer_cancel_requested',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            lastStatusAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            cancelledBy: uid,
            previousStatus,
            cancellationSource: 'customer_ui_review',
            ...(cancelReason ? { cancelReason, cancellationReasonText: cancelReason } : {}),
            ...(cancellationReasonCode ? { cancellationReasonCode } : {}),
        });
        console.log('CUSTOMER_JOB_CANCEL_SUCCESS', { jobId, review: true });
        await writeCancellationTaskLog({
            jobId,
            customerId,
            event: 'customer_cancel_requested',
            message: 'Müşteri iptal talebi oluşturdu (inceleme gerektiriyor).',
            previousStatus,
            cancelReason,
            cancellationReasonCode,
        });
        return { success: true, jobId, status: 'customer_cancel_requested', review: true };
    }
    if (!CUSTOMER_CANCELLABLE.has(previousStatus)) {
        if (CUSTOMER_CANCEL_REVIEW.has(previousStatus)) {
            throw new https_1.HttpsError('failed-precondition', 'Bu aşamada doğrudan iptal edilemez. İptal talebi oluşturun.');
        }
        throw new https_1.HttpsError('failed-precondition', 'Bu iş şu anda iptal edilemez.');
    }
    await updateJobIfUnchanged(jobRef, previousStatus, {
        status: 'cancelled',
        offerStatus: 'closed',
        cancelledAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        cancelledBy: uid,
        previousStatus,
        cancellationSource: 'customer_ui',
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        lastStatusAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        ...(cancelReason ? { cancelReason, cancellationReasonText: cancelReason } : {}),
        ...(cancellationReasonCode ? { cancellationReasonCode } : {}),
    });
    await closeOpenOffers(jobId).catch((error) => {
        console.error('CUSTOMER_JOB_CANCEL_OFFER_CLEANUP_FAILED', { jobId, error });
    });
    const providerId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
    await (0, provider_job_lock_1.releaseProviderFromJob)(providerId, jobId).catch((error) => {
        console.error('CUSTOMER_JOB_CANCEL_PROVIDER_RELEASE_FAILED', { jobId, error });
    });
    await (0, customer_active_flow_1.releaseCustomerActiveFlow)(customerId, { onlyIfJobId: jobId });
    console.log('CUSTOMER_ACTIVE_JOB_CLEARED', { jobId, customerId });
    console.log('CUSTOMER_JOB_CANCEL_SUCCESS', { jobId });
    await writeCancellationTaskLog({
        jobId,
        customerId,
        event: 'customer_cancelled',
        message: 'Müşteri işi doğrudan iptal etti.',
        previousStatus,
        cancelReason,
        cancellationReasonCode,
    });
    return { success: true, jobId, status: 'cancelled' };
}
async function reconcileCustomerActiveFlowHandler(request) {
    const uid = assertAuth(request);
    const userRef = db().collection('users').doc(uid);
    const userSnap = await userRef.get();
    const user = (userSnap.data() ?? {});
    const activeJobId = String(user.activeCustomerJobId ?? user.activeCustomerProjectId ?? '').trim();
    if (!user.hasActiveCustomerFlow || !activeJobId) {
        return { cleared: false, reason: 'no_active_flow' };
    }
    const jobSnap = await db().collection('jobs').doc(activeJobId).get();
    if (!jobSnap.exists) {
        await (0, customer_active_flow_1.releaseCustomerActiveFlow)(uid, { onlyIfJobId: activeJobId });
        console.log('CUSTOMER_ACTIVE_JOB_CLEARED', { jobId: activeJobId, reason: 'missing_job' });
        return { cleared: true, jobId: activeJobId, reason: 'missing_job' };
    }
    const status = normalizeStatus(jobSnap.data()?.status);
    if (!isTerminalStatus(status)) {
        return { cleared: false, jobId: activeJobId, status };
    }
    await (0, customer_active_flow_1.releaseCustomerActiveFlow)(uid, { onlyIfJobId: activeJobId });
    console.log('CUSTOMER_TERMINAL_JOB_REDIRECTED', { jobId: activeJobId, status });
    console.log('CUSTOMER_ACTIVE_JOB_CLEARED', { jobId: activeJobId, customerId: uid });
    return { cleared: true, jobId: activeJobId, status };
}
exports.cancelCustomerJob = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    try {
        return await cancelCustomerJobHandler(request);
    }
    catch (error) {
        if (error instanceof https_1.HttpsError) {
            console.log('CUSTOMER_JOB_CANCEL_FAILURE', {
                code: error.code,
                message: error.message,
            });
            throw error;
        }
        console.error('CUSTOMER_JOB_CANCEL_FAILURE', error);
        throw new https_1.HttpsError('internal', 'İptal işlemi tamamlanamadı. Lütfen tekrar deneyin.');
    }
});
exports.reconcileCustomerActiveFlow = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    try {
        return await reconcileCustomerActiveFlowHandler(request);
    }
    catch (error) {
        if (error instanceof https_1.HttpsError)
            throw error;
        console.error('RECONCILE_ACTIVE_FLOW_FAILURE', error);
        throw new https_1.HttpsError('internal', 'Aktif iş durumu güncellenemedi. Lütfen tekrar deneyin.');
    }
});
