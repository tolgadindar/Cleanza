"use strict";
/**
 * Phase 05/06: server-owned provider field advances.
 * Steps: on_the_way → arrived → started → completed (then otp_pending).
 * Applies to direct-service jobs and published project child work packages.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.advanceProviderWorkflow = void 0;
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const reminder_scheduler_1 = require("../notifications/reminder_scheduler");
const provider_workflow_order_1 = require("./provider_workflow_order");
const db = () => (0, admin_sdk_1.adminFirestore)();
function acceptedProviderId(job) {
    return String(job.acceptedProviderId ?? job.providerId ?? '').trim();
}
/** True for direct-service jobs and discovery-derived child work packages. */
function isProviderFieldWorkflowJob(job) {
    const st = String(job.status ?? '');
    if (st.startsWith('discovery_'))
        return false;
    const isChild = job.isProjectChild === true ||
        String(job.parentDiscoveryJobId ?? '').trim().length > 0;
    // Discovery parent jobs use advanceDiscoveryWorkflow — not this callable.
    if (!isChild &&
        (job.requiresDiscovery === true || job.discoveryRequired === true)) {
        return false;
    }
    const flow = String(job.flowType ?? job.jobFlowType ?? '').trim();
    if (flow === 'discovery')
        return false;
    return true;
}
exports.advanceProviderWorkflow = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const jobId = String(request.data?.jobId ?? '').trim();
    const step = String(request.data?.step ?? '').trim();
    if (!jobId || !step) {
        throw new https_1.HttpsError('invalid-argument', 'jobId ve step gerekli');
    }
    if (!provider_workflow_order_1.PROVIDER_ADVANCE_TARGET_STATUS[step]) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz adım. on_the_way|arrived|started|completed kullanın.');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobSnap.data();
    if (!isProviderFieldWorkflowJob(job)) {
        throw new https_1.HttpsError('failed-precondition', 'Bu çağrı keşif ana işleri için kullanılamaz. İş paketleri ve doğrudan hizmet için geçerlidir.');
    }
    const assigned = acceptedProviderId(job);
    if (!assigned || assigned !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu iş size atanmamış');
    }
    const isTestData = job.isTestData === true ||
        job.isMockPayment === true ||
        String(job.testRunId ?? '').trim().length > 0;
    if (isTestData) {
        const jobRun = String(job.testRunId ?? '').trim();
        const userSnap = await db().collection('users').doc(uid).get();
        const user = (userSnap.data() ?? {});
        const activeRun = String(user.activeSuperTestRunId ?? user.activeTestRunId ?? '').trim();
        if (jobRun &&
            activeRun &&
            jobRun !== activeRun &&
            user.isSuperTestAccount === true) {
            throw new https_1.HttpsError('failed-precondition', 'Bu test kaydı aktif test çalıştırmasına ait değil.', { code: 'TEST_RUN_MISMATCH', jobRun, activeRun });
        }
    }
    const currentStatus = String(job.status ?? '').trim();
    if ((0, provider_workflow_order_1.isProviderAdvanceIdempotent)(step, currentStatus)) {
        console.log('PROVIDER_WORKFLOW_IDEMPOTENT', { jobId, step, providerId: uid });
        return { ok: true, jobId, step, status: currentStatus, idempotent: true };
    }
    if (!(0, provider_workflow_order_1.isProviderAdvanceAllowed)(step, currentStatus)) {
        throw new https_1.HttpsError('failed-precondition', 'Bu adım henüz kullanılamıyor. Önce mevcut adımı tamamlayın.', { code: 'PROVIDER_STEP_OUT_OF_ORDER', currentStatus, step });
    }
    // Before complete: require before/after evidence (server markers or docs).
    // Phase 10: no silent Super Test bypass — use recordJobEvidenceStage first.
    if (step === 'completed') {
        const workflowMedia = job.workflow ?? {};
        const beforeList = Array.isArray(workflowMedia.beforeMedia)
            ? workflowMedia.beforeMedia
            : [];
        const afterList = Array.isArray(workflowMedia.afterMedia)
            ? workflowMedia.afterMedia
            : [];
        const beforeOk = workflowMedia.beforeMediaCompleted === true ||
            job.beforeMediaComplete === true ||
            job.hasBeforeEvidence === true ||
            beforeList.length > 0;
        const afterOk = workflowMedia.afterMediaCompleted === true ||
            job.afterMediaComplete === true ||
            job.hasAfterEvidence === true ||
            afterList.length > 0;
        if (!beforeOk || !afterOk) {
            if (job.phase05EvidenceBypass !== true && job.phase10EvidenceBypass !== true) {
                throw new https_1.HttpsError('failed-precondition', 'Bu adımı geçmek için başlangıç ve bitiş kanıtı zorunludur.', { code: 'EVIDENCE_REQUIRED' });
            }
            console.log('PROVIDER_WORKFLOW_EVIDENCE_BYPASS_EXPLICIT', {
                jobId,
                explicit: true,
            });
        }
        // Open correction blocks Bitirdim completion.
        if (String(job.status) === 'correction_required') {
            throw new https_1.HttpsError('failed-precondition', 'Açık düzeltme talebi varken iş tamamlanamaz.', { code: 'OPEN_CORRECTION' });
        }
    }
    const target = provider_workflow_order_1.PROVIDER_ADVANCE_TARGET_STATUS[step];
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const workflow = job.workflow ?? {};
    const updates = {
        status: target,
        updatedAt: ts,
        lastStatusAt: ts,
    };
    const workflowUpdates = { ...workflow };
    switch (step) {
        case 'on_the_way':
            updates.departedAt = ts;
            workflowUpdates.providerOnTheWayAt = ts;
            break;
        case 'arrived':
            updates.arrivedAt = ts;
            workflowUpdates.providerArrivedAt = ts;
            break;
        case 'started':
            updates.workStartedAt = ts;
            workflowUpdates.workStartedAt = ts;
            break;
        case 'completed':
            updates.workCompletedAt = ts;
            workflowUpdates.workCompletedAt = ts;
            // Phase 10: Bitirdim → work_completed (awaiting quality review).
            // OTP is enabled only after approveJobQualityReview.
            updates.status = 'work_completed';
            workflowUpdates.otpRequired = false;
            workflowUpdates.awaitingQualityReview = true;
            break;
        default:
            break;
    }
    const lat = request.data?.lat;
    const lng = request.data?.lng;
    if (step === 'on_the_way' &&
        typeof lat === 'number' &&
        typeof lng === 'number' &&
        Number.isFinite(lat) &&
        Number.isFinite(lng)) {
        updates.providerLocation = {
            lat,
            lng,
            updatedAt: ts,
        };
    }
    updates.workflow = workflowUpdates;
    await jobRef.update(updates);
    console.log('PROVIDER_WORKFLOW_ADVANCED', {
        jobId,
        step,
        from: currentStatus,
        to: updates.status,
        providerId: uid,
    });
    if (step === 'started') {
        (0, reminder_scheduler_1.scheduleWorkStartedReminder)({ providerId: uid, jobId }).catch((error) => {
            console.error('SCHEDULE_WORK_STARTED_REMINDER_FAILED', { jobId, error });
        });
    }
    if (step === 'completed') {
        const customerId = String(job.customerId ?? job.userId ?? '').trim();
        if (customerId) {
            (0, reminder_scheduler_1.scheduleJobCompletedReminders)({ customerId, jobId }).catch((error) => {
                console.error('SCHEDULE_JOB_COMPLETED_REMINDER_FAILED', { jobId, error });
            });
        }
    }
    return {
        ok: true,
        jobId,
        step,
        status: updates.status,
        previousStatus: currentStatus,
    };
});
