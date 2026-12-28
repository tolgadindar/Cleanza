"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__phase10TestHooks = exports.markJobCancellationMockState = exports.rejectContractChangeOrder = exports.activateContractChangeOrderMockPayment = exports.acceptContractChangeOrder = exports.resolveJobIncident = exports.createJobIncident = exports.adminForceCompleteJob = exports.submitJobCorrection = exports.requestJobCorrection = exports.resendJobOtp = exports.approveJobQualityReview = exports.recordJobEvidenceStage = exports.OTP_ATTEMPT_WINDOW_MS = exports.MAX_OTP_ATTEMPTS = exports.effectiveOtpAttempts = void 0;
exports.isMockPaymentJob = isMockPaymentJob;
exports.evaluateEvidenceComplete = evaluateEvidenceComplete;
exports.evaluateOtpEligibilityPure = evaluateOtpEligibilityPure;
exports.loadOtpGateContext = loadOtpGateContext;
exports.createFinalDeliveryRecord = createFinalDeliveryRecord;
exports.revokeOperationalAddressAccess = revokeOperationalAddressAccess;
exports.applyChangeOrderPaymentSideEffects = applyChangeOrderPaymentSideEffects;
/**
 * Phase 10 — Evidence, quality, correction, Change Order, incident, OTP gates,
 * final delivery and address revocation. Server is the authority.
 */
const crypto_1 = require("crypto");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const firestore_1 = require("firebase-admin/firestore");
const category_evidence_checklist_1 = require("./category_evidence_checklist");
const product_order_core_1 = require("./product_order_core");
const staff_permissions_1 = require("../admin/staff_permissions");
const job_otp_delivery_1 = require("./job_otp_delivery");
Object.defineProperty(exports, "effectiveOtpAttempts", { enumerable: true, get: function () { return job_otp_delivery_1.effectiveOtpAttempts; } });
Object.defineProperty(exports, "MAX_OTP_ATTEMPTS", { enumerable: true, get: function () { return job_otp_delivery_1.MAX_OTP_ATTEMPTS; } });
Object.defineProperty(exports, "OTP_ATTEMPT_WINDOW_MS", { enumerable: true, get: function () { return job_otp_delivery_1.OTP_ATTEMPT_WINDOW_MS; } });
const notification_secrets_1 = require("../notifications/notification_secrets");
const iyzico_config_1 = require("../payments/iyzico_config");
const iyzico_release_1 = require("../payments/iyzico_release");
const notification_engine_1 = require("../notifications/notification_engine");
const db = () => (0, admin_sdk_1.adminFirestore)();
const MAX_CORRECTION_CYCLES = 2;
const FINAL_DELIVERIES = 'finalDeliveries';
const JOB_CORRECTIONS = 'jobCorrections';
const JOB_INCIDENTS = 'jobIncidents';
const JOB_EVIDENCE = 'jobEvidence';
const JOB_REVIEWS = 'jobQualityReviews';
function trMessage(code) {
    switch (code) {
        case 'WRONG_STATUS':
            return 'OTP onayı bu aşamada yapılamaz.';
        case 'EVIDENCE_INCOMPLETE':
            return 'Gerekli kanıtlar tamamlanmadan OTP kullanılamaz.';
        case 'OPEN_CORRECTION':
            return 'Açık düzeltme talebi varken OTP kullanılamaz.';
        case 'REVIEW_NOT_APPROVED':
            return 'Kalite onayı tamamlanmadan OTP kullanılamaz.';
        case 'BLOCKING_INCIDENT':
            return 'Açık engelleyici olay varken iş kapatılamaz.';
        case 'PAYMENT_BLOCKED':
            return 'Ödeme durumu kapanışa uygun değil.';
        case 'TEST_RUN_MISMATCH':
            return 'Bu test kaydı aktif test çalıştırmasına ait değil.';
        case 'OTP_ATTEMPTS_EXCEEDED':
            return 'Onay kodu deneme limiti aşıldı. 1 saat sonra tekrar deneyin veya destek ile iletişime geçin.';
        case 'OTP_ALREADY_USED':
            return 'Bu onay kodu daha önce kullanıldı.';
        case 'ALREADY_CLOSED':
            return 'Bu iş zaten tamamlandı.';
        case 'UNAUTHORIZED':
            return 'Bu işlem için yetkiniz yok.';
        case 'DUPLICATE_FINAL_DELIVERY':
            return 'Bu iş için teslim kaydı zaten oluşturuldu.';
        default:
            return 'İşlem şu anda tamamlanamıyor.';
    }
}
function isMockPaymentJob(job) {
    return (job.isMockPayment === true ||
        String(job.paymentStatus ?? '') === 'mock_paid' ||
        String(job.paymentProvider ?? '') === 'mock');
}
function workflowOf(job) {
    return job.workflow ?? {};
}
/** Pure evidence completeness from job + optional evidence docs. */
function hasAllLabels(list, required) {
    const present = new Set(list.map((e) => String(e.label ?? '').trim()).filter(Boolean));
    return required.every((label) => present.has(label));
}
function evaluateEvidenceComplete(job, evidenceDocs = []) {
    const workflow = workflowOf(job);
    // Ürün + montaj siparişi: tek kanıt "takılı ürün" fotoğrafı (sahip kararı
    // 2026-12-07). Elektrik kategorisinin 4 etiketli listesi burada aranmaz.
    if (String(job.jobKind ?? '') === 'product_install') {
        const afterOk = (0, product_order_core_1.productInstallEvidenceOk)(job);
        return { beforeOk: true, afterOk, ok: afterOk };
    }
    const beforeList = Array.isArray(workflow.beforeMedia)
        ? workflow.beforeMedia
        : [];
    const afterList = Array.isArray(workflow.afterMedia)
        ? workflow.afterMedia
        : [];
    const stages = new Set(evidenceDocs.map((d) => String(d.evidenceStage ?? '').trim()));
    const category = String(job.category ?? '').trim();
    const beforeRequired = (0, category_evidence_checklist_1.requiredBeforeLabels)(category);
    const afterRequired = (0, category_evidence_checklist_1.requiredAfterLabels)(category);
    // Category-specific checklist (Kanıt ve kalite sistemi §11): a generic
    // "at least one photo" no longer satisfies categories with a defined
    // multi-shot checklist — every required label must be present.
    const beforeOk = beforeRequired.length > 0
        ? hasAllLabels(beforeList, beforeRequired)
        : workflow.beforeMediaCompleted === true ||
            job.beforeMediaComplete === true ||
            job.hasBeforeEvidence === true ||
            beforeList.length > 0 ||
            stages.has('before');
    const afterOk = afterRequired.length > 0
        ? hasAllLabels(afterList, afterRequired)
        : workflow.afterMediaCompleted === true ||
            job.afterMediaComplete === true ||
            job.hasAfterEvidence === true ||
            afterList.length > 0 ||
            stages.has('after');
    return { beforeOk, afterOk, ok: beforeOk && afterOk };
}
/** Pure OTP eligibility (no I/O). */
function evaluateOtpEligibilityPure(params) {
    const { job } = params;
    const reasons = [];
    const status = String(job.status ?? '').trim();
    const workflow = workflowOf(job);
    if (status === 'completed' || job.completedAt != null) {
        return {
            ok: false,
            code: 'ALREADY_CLOSED',
            message: trMessage('ALREADY_CLOSED'),
            reasons: ['already_closed'],
        };
    }
    if (!params.actorIsCustomer && !params.actorIsProvider) {
        return {
            ok: false,
            code: 'UNAUTHORIZED',
            message: trMessage('UNAUTHORIZED'),
            reasons: ['unauthorized'],
        };
    }
    if (status !== 'otp_pending' && status !== 'work_completed_waiting_otp') {
        return {
            ok: false,
            code: 'WRONG_STATUS',
            message: trMessage('WRONG_STATUS'),
            reasons: ['wrong_status', status],
        };
    }
    if (workflow.otpConfirmed === true || workflow.otpUsedAt != null) {
        return {
            ok: false,
            code: 'OTP_ALREADY_USED',
            message: trMessage('OTP_ALREADY_USED'),
            reasons: ['otp_already_used'],
        };
    }
    const attempts = Number(params.otpAttempts ?? (0, job_otp_delivery_1.effectiveOtpAttempts)(workflow));
    if (attempts >= job_otp_delivery_1.MAX_OTP_ATTEMPTS) {
        return {
            ok: false,
            code: 'OTP_ATTEMPTS_EXCEEDED',
            message: trMessage('OTP_ATTEMPTS_EXCEEDED'),
            reasons: ['otp_attempts_exceeded'],
        };
    }
    const evidence = evaluateEvidenceComplete(job, params.evidenceDocs ?? []);
    if (!evidence.ok) {
        reasons.push('evidence_incomplete');
        if (!evidence.beforeOk)
            reasons.push('before_evidence_missing');
        if (!evidence.afterOk)
            reasons.push('after_evidence_missing');
        return {
            ok: false,
            code: 'EVIDENCE_INCOMPLETE',
            message: trMessage('EVIDENCE_INCOMPLETE'),
            reasons,
        };
    }
    if (params.openCorrectionCount > 0) {
        return {
            ok: false,
            code: 'OPEN_CORRECTION',
            message: trMessage('OPEN_CORRECTION'),
            reasons: ['open_correction'],
        };
    }
    if (!params.reviewApproved && job.phase10ReviewRequired !== false) {
        // Review required unless explicitly waived (legacy Super Test fixtures).
        const approved = workflow.qualityApproved === true ||
            job.qualityApproved === true ||
            job.customerQualityApproved === true;
        if (!approved && !params.reviewApproved) {
            return {
                ok: false,
                code: 'REVIEW_NOT_APPROVED',
                message: trMessage('REVIEW_NOT_APPROVED'),
                reasons: ['review_not_approved'],
            };
        }
    }
    if (params.blockingIncidentOpen > 0) {
        return {
            ok: false,
            code: 'BLOCKING_INCIDENT',
            message: trMessage('BLOCKING_INCIDENT'),
            reasons: ['blocking_incident'],
        };
    }
    const paymentOk = isMockPaymentJob(job) ||
        String(job.paymentStatus ?? '') === 'odemeAlindi' ||
        String(job.paymentStatus ?? '') === 'odeme_alindi' ||
        String(job.paymentStatus ?? '') === 'mock_paid' ||
        String(job.paymentStage ?? '') === 'paid' ||
        String(job.paymentStage ?? '') === 'captured' ||
        String(job.paymentState ?? '') === 'paid_held' ||
        job.isPaid === true;
    if (!paymentOk) {
        return {
            ok: false,
            code: 'PAYMENT_BLOCKED',
            message: trMessage('PAYMENT_BLOCKED'),
            reasons: ['payment_blocked'],
        };
    }
    if (job.isTestData === true) {
        const jobRun = String(job.testRunId ?? '').trim();
        const active = String(params.activeSuperTestRunId ?? '').trim();
        if (jobRun && active && jobRun !== active) {
            return {
                ok: false,
                code: 'TEST_RUN_MISMATCH',
                message: trMessage('TEST_RUN_MISMATCH'),
                reasons: ['test_run_mismatch'],
            };
        }
    }
    return { ok: true, reasons: [] };
}
async function loadOtpGateContext(jobId, job) {
    const [evidenceSnap, correctionsSnap, incidentsSnap, reviewsSnap, deliverySnap] = await Promise.all([
        db().collection(JOB_EVIDENCE).where('jobId', '==', jobId).limit(40).get(),
        db()
            .collection(JOB_CORRECTIONS)
            .where('jobId', '==', jobId)
            .where('status', 'in', ['open', 'resubmitted', 'in_progress'])
            .limit(10)
            .get(),
        db()
            .collection(JOB_INCIDENTS)
            .where('jobId', '==', jobId)
            .where('blocking', '==', true)
            .where('status', 'in', ['open', 'investigating'])
            .limit(10)
            .get(),
        db()
            .collection(JOB_REVIEWS)
            .where('jobId', '==', jobId)
            .where('decision', '==', 'approved')
            .limit(5)
            .get(),
        db()
            .collection(FINAL_DELIVERIES)
            .where('jobId', '==', jobId)
            .limit(1)
            .get(),
    ]);
    const workflow = workflowOf(job);
    // Quality review is auto-approved by default (the customer isn't asked
    // for a separate confirmation step) — evidence completeness, open
    // corrections and blocking incidents are already their own independent
    // gate checks and remain fully enforced. A job can opt into the manual
    // approveJobQualityReview flow instead by setting
    // phase10ReviewRequired:true (not currently used by any live creation
    // path, kept for a future staff-flagged-job case).
    const reviewApproved = job.phase10ReviewRequired !== true ||
        !reviewsSnap.empty ||
        workflow.qualityApproved === true ||
        job.qualityApproved === true ||
        job.customerQualityApproved === true;
    return {
        evidenceDocs: evidenceSnap.docs.map((d) => d.data()),
        openCorrectionCount: correctionsSnap.size,
        blockingIncidentOpen: incidentsSnap.size,
        reviewApproved,
        // The customer pressed "İşi Onaylıyorum" (server-written record only).
        customerReviewRecorded: !reviewsSnap.empty,
        hasFinalDelivery: !deliverySnap.empty,
        existingFinalDeliveryId: deliverySnap.empty ? null : deliverySnap.docs[0].id,
    };
}
async function createFinalDeliveryRecord(params) {
    const existing = await db()
        .collection(FINAL_DELIVERIES)
        .where('jobId', '==', params.jobId)
        .limit(1)
        .get();
    if (!existing.empty) {
        return { finalDeliveryId: existing.docs[0].id, created: false };
    }
    const finalDeliveryId = `fd_${params.jobId}`;
    const ref = db().collection(FINAL_DELIVERIES).doc(finalDeliveryId);
    const snap = await ref.get();
    if (snap.exists) {
        return { finalDeliveryId, created: false };
    }
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    await ref.set({
        finalDeliveryId,
        jobId: params.jobId,
        customerId: String(params.job.customerId ?? params.job.userId ?? ''),
        providerId: String(params.job.acceptedProviderId ?? params.job.providerId ?? ''),
        progressPercent: 100,
        completedAt: ts,
        createdAt: ts,
        otpConfirmedBy: params.otpConfirmedBy,
        actorUid: params.actorUid,
        isTestData: params.job.isTestData === true,
        testRunId: params.job.testRunId ?? null,
        immutable: true,
    });
    return { finalDeliveryId, created: true };
}
async function revokeOperationalAddressAccess(jobId, job) {
    const revoked = [];
    const providerId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
    const viewers = Array.isArray(job.addressViewerUids)
        ? job.addressViewerUids.map((v) => String(v).trim())
        : [];
    const discoveryOp = String(job.assignedDiscoveryOperatorId ?? '').trim();
    const toRevoke = new Set([
        ...viewers.filter(Boolean),
        ...(providerId ? [providerId] : []),
        ...(discoveryOp ? [discoveryOp] : []),
    ]);
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const patch = {
        addressLocked: true,
        fullAddressHidden: true,
        addressHiddenUntilPayment: true,
        operationalAddressRevokedAt: ts,
        operationalAddressRevoked: true,
        updatedAt: ts,
    };
    if (toRevoke.size > 0) {
        patch.addressViewerUids = firestore_1.FieldValue.delete();
    }
    await db().collection('jobs').doc(jobId).set(patch, { merge: true });
    for (const uid of toRevoke) {
        revoked.push(uid);
    }
    return revoked;
}
async function assertSuperTestBoundary(uid, job) {
    if (job.isTestData !== true)
        return '';
    const userSnap = await db().collection('users').doc(uid).get();
    const user = (userSnap.data() ?? {});
    const active = String(user.activeSuperTestRunId ?? user.activeTestRunId ?? '').trim();
    const jobRun = String(job.testRunId ?? '').trim();
    if (jobRun &&
        active &&
        jobRun !== active &&
        user.isSuperTestAccount === true) {
        throw new https_1.HttpsError('failed-precondition', trMessage('TEST_RUN_MISMATCH'), { code: 'TEST_RUN_MISMATCH' });
    }
    return active;
}
function requireAuth(request) {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    return uid;
}
/** Record before/after evidence (server authority). Idempotent per stage. */
exports.recordJobEvidenceStage = (0, https_1.onCall)(async (request) => {
    const uid = requireAuth(request);
    const jobId = String(request.data?.jobId ?? '').trim();
    const stage = String(request.data?.evidenceStage ?? '').trim();
    const mediaUrl = String(request.data?.mediaUrl ?? '').trim();
    if (!jobId || (stage !== 'before' && stage !== 'after' && stage !== 'correction')) {
        throw new https_1.HttpsError('invalid-argument', 'jobId ve evidenceStage (before|after|correction) gerekli.');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobSnap.data();
    await assertSuperTestBoundary(uid, job);
    const providerId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
    if (providerId !== uid) {
        throw new https_1.HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
    }
    const status = String(job.status ?? '');
    if (stage === 'before') {
        if (!['provider_arrived', 'work_started', 'correction_required'].includes(status)) {
            throw new https_1.HttpsError('failed-precondition', 'Başlangıç kanıtı bu aşamada yüklenemez.');
        }
    }
    if (stage === 'after') {
        if (!['work_started', 'correction_required'].includes(status)) {
            throw new https_1.HttpsError('failed-precondition', 'Bitiş kanıtı iş başlamadan yüklenemez.');
        }
    }
    const idempotencyKey = String(request.data?.idempotencyKey ?? `${jobId}_${stage}_${uid}`).trim();
    const existing = await db()
        .collection(JOB_EVIDENCE)
        .where('jobId', '==', jobId)
        .where('evidenceStage', '==', stage)
        .where('uploadedBy', '==', uid)
        .limit(1)
        .get();
    if (!existing.empty && stage !== 'correction') {
        return { ok: true, evidenceId: existing.docs[0].id, idempotent: true };
    }
    // Prevent reuse across unrelated jobs: mediaUrl already bound to another job.
    if (mediaUrl && !mediaUrl.startsWith('supertest://')) {
        const reuse = await db()
            .collection(JOB_EVIDENCE)
            .where('mediaUrl', '==', mediaUrl)
            .limit(1)
            .get();
        if (!reuse.empty && String(reuse.docs[0].data().jobId) !== jobId) {
            throw new https_1.HttpsError('failed-precondition', 'Bu kanıt başka bir işe ait; yeniden kullanılamaz.', { code: 'EVIDENCE_REUSE_DENIED' });
        }
    }
    const evidenceId = `ev_${(0, crypto_1.randomBytes)(8).toString('hex')}`;
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const url = mediaUrl ||
        (job.isTestData === true
            ? `supertest://evidence/${jobId}/${stage}`
            : '');
    if (!url) {
        throw new https_1.HttpsError('invalid-argument', 'Kanıt medya adresi gerekli.');
    }
    await db().collection(JOB_EVIDENCE).doc(evidenceId).set({
        evidenceId,
        jobId,
        evidenceStage: stage,
        mediaUrl: url,
        uploadedBy: uid,
        correctionId: request.data?.correctionId
            ? String(request.data.correctionId)
            : null,
        idempotencyKey,
        createdAt: ts,
        serverTimestamp: ts,
        isTestData: job.isTestData === true,
        testRunId: job.testRunId ?? null,
        immutable: true,
    });
    const workflow = workflowOf(job);
    const mediaPatch = { ...workflow };
    if (stage === 'before') {
        mediaPatch.beforeMediaCompleted = true;
        mediaPatch.beforeMedia = Array.isArray(workflow.beforeMedia)
            ? [...workflow.beforeMedia, url]
            : [url];
    }
    if (stage === 'after') {
        mediaPatch.afterMediaCompleted = true;
        mediaPatch.afterMedia = Array.isArray(workflow.afterMedia)
            ? [...workflow.afterMedia, url]
            : [url];
    }
    await jobRef.set({
        workflow: mediaPatch,
        ...(stage === 'before' ? { hasBeforeEvidence: true, beforeMediaComplete: true } : {}),
        ...(stage === 'after' ? { hasAfterEvidence: true, afterMediaComplete: true } : {}),
        updatedAt: ts,
    }, { merge: true });
    return { ok: true, evidenceId, idempotent: false };
});
/** Customer (or authorized reviewer) approves quality → otp_pending. */
exports.approveJobQualityReview = (0, https_1.onCall)({ secrets: [...notification_secrets_1.NOTIFICATION_SMS_SECRETS] }, async (request) => {
    const uid = requireAuth(request);
    const jobId = String(request.data?.jobId ?? '').trim();
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli');
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobSnap.data();
    await assertSuperTestBoundary(uid, job);
    const customerId = String(job.customerId ?? job.userId ?? '').trim();
    if (customerId !== uid) {
        throw new https_1.HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
    }
    const status = String(job.status ?? '');
    if (status === 'otp_pending' || status === 'work_completed_waiting_otp') {
        return { ok: true, jobId, status, idempotent: true };
    }
    if (status !== 'work_completed' && status !== 'correction_resubmitted' && status !== 'customer_review') {
        throw new https_1.HttpsError('failed-precondition', 'Kalite onayı bu aşamada yapılamaz.');
    }
    const openCorrections = await db()
        .collection(JOB_CORRECTIONS)
        .where('jobId', '==', jobId)
        .where('status', 'in', ['open', 'resubmitted', 'in_progress'])
        .limit(5)
        .get();
    // Open (not yet resubmitted) corrections block approval.
    const blockingOpen = openCorrections.docs.filter((d) => String(d.data().status) === 'open' || String(d.data().status) === 'in_progress');
    if (blockingOpen.length > 0) {
        throw new https_1.HttpsError('failed-precondition', trMessage('OPEN_CORRECTION'), { code: 'OPEN_CORRECTION' });
    }
    // Resubmitted corrections are closed by this approval decision.
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    for (const d of openCorrections.docs) {
        if (String(d.data().status) === 'resubmitted') {
            await d.ref.set({
                status: 'closed',
                closedAt: ts,
                closedBy: uid,
                closedReason: 'quality_approved',
            }, { merge: true });
        }
    }
    const evidenceCtx = await loadOtpGateContext(jobId, job);
    const evidence = evaluateEvidenceComplete(job, evidenceCtx.evidenceDocs);
    if (!evidence.ok) {
        throw new https_1.HttpsError('failed-precondition', trMessage('EVIDENCE_INCOMPLETE'), { code: 'EVIDENCE_INCOMPLETE' });
    }
    const reviewId = `jqr_${(0, crypto_1.randomBytes)(8).toString('hex')}`;
    await db().collection(JOB_REVIEWS).doc(reviewId).set({
        reviewId,
        jobId,
        decision: 'approved',
        reviewerUid: uid,
        createdAt: ts,
        immutable: true,
        isTestData: job.isTestData === true,
        testRunId: job.testRunId ?? null,
    });
    const workflow = workflowOf(job);
    // Real jobs get a real SMS-delivered code (hash only, never plaintext, kept server-only);
    // test jobs keep the existing fixed 123456 so Super Test flows are
    // unaffected. Reuses the `customerId` resolved above for the auth check.
    if (job.isTestData !== true) {
        const otp = await (0, job_otp_delivery_1.generateAndSendJobOtp)({
            scopeId: jobId,
            customerId,
            message: job_otp_delivery_1.jobOtpSms,
        });
        await (0, job_otp_delivery_1.otpStateRef)(jobRef).set((0, job_otp_delivery_1.issuedOtpState)(otp), { merge: true });
    }
    await jobRef.set({
        status: 'otp_pending',
        qualityApproved: true,
        customerQualityApproved: true,
        qualityApprovedAt: ts,
        qualityApprovedBy: uid,
        workflow: {
            ...workflow,
            qualityApproved: true,
            qualityApprovedAt: ts,
            otpRequired: true,
            ...(job.isTestData === true && !workflow.testOtp
                ? { testOtp: '123456' }
                : {}),
            otpCodeHash: (0, admin_sdk_1.adminFieldValue)().delete(),
        },
        updatedAt: ts,
        lastStatusAt: ts,
    }, { merge: true });
    return { ok: true, jobId, status: 'otp_pending', reviewId, idempotent: false };
});
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
/**
 * Re-sends the job completion OTP. Real (non-test) jobs only — test jobs
 * already use the fixed 123456 code and never had one to resend.
 */
exports.resendJobOtp = (0, https_1.onCall)({ secrets: [...notification_secrets_1.NOTIFICATION_SMS_SECRETS] }, async (request) => {
    const uid = requireAuth(request);
    const jobId = String(request.data?.jobId ?? '').trim();
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli');
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobSnap.data();
    const customerId = String(job.customerId ?? job.userId ?? '').trim();
    const providerId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
    if (uid !== customerId && uid !== providerId) {
        throw new https_1.HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
    }
    const status = String(job.status ?? '');
    if (status !== 'otp_pending' && status !== 'work_completed_waiting_otp') {
        throw new https_1.HttpsError('failed-precondition', 'Onay kodu bu aşamada gönderilemez.');
    }
    if (job.isTestData === true) {
        throw new https_1.HttpsError('failed-precondition', 'Test işlerinde sabit kod kullanılır.');
    }
    const otpState = (await (0, job_otp_delivery_1.otpStateRef)(jobRef).get()).data() ?? {};
    const lastSentAtMs = otpState.otpLastSentAt?.toMillis?.() ?? 0;
    if (Date.now() - lastSentAtMs < OTP_RESEND_COOLDOWN_MS) {
        throw new https_1.HttpsError('resource-exhausted', 'Lütfen tekrar göndermeden önce biraz bekleyin.');
    }
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const otp = await (0, job_otp_delivery_1.generateAndSendJobOtp)({
        scopeId: jobId,
        customerId,
        message: job_otp_delivery_1.jobOtpSms,
    });
    await (0, job_otp_delivery_1.otpStateRef)(jobRef).set((0, job_otp_delivery_1.issuedOtpState)(otp), { merge: true });
    await jobRef.set({ workflow: { otpCodeHash: (0, admin_sdk_1.adminFieldValue)().delete() }, updatedAt: ts }, { merge: true });
    return { ok: true, sendStatus: otp.sendStatus };
});
/** Request correction — returns job to correction_required. */
exports.requestJobCorrection = (0, https_1.onCall)(async (request) => {
    const uid = requireAuth(request);
    const jobId = String(request.data?.jobId ?? '').trim();
    const reason = String(request.data?.reason ?? '').trim();
    const items = Array.isArray(request.data?.requiredItems)
        ? request.data.requiredItems.map((x) => String(x))
        : [];
    if (!jobId || !reason) {
        throw new https_1.HttpsError('invalid-argument', 'jobId ve reason gerekli.');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobSnap.data();
    await assertSuperTestBoundary(uid, job);
    const customerId = String(job.customerId ?? job.userId ?? '').trim();
    if (customerId !== uid) {
        throw new https_1.HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
    }
    const status = String(job.status ?? '');
    const activeExisting = String(job.activeCorrectionId ?? '').trim();
    if (status === 'correction_required' && activeExisting) {
        return {
            ok: true,
            correctionId: activeExisting,
            idempotent: true,
            status,
        };
    }
    if (status !== 'work_completed' &&
        status !== 'correction_resubmitted' &&
        status !== 'otp_pending') {
        throw new https_1.HttpsError('failed-precondition', 'Düzeltme talebi yalnızca inceleme aşamasında oluşturulabilir.');
    }
    const open = await db()
        .collection(JOB_CORRECTIONS)
        .where('jobId', '==', jobId)
        .where('status', 'in', ['open', 'resubmitted', 'in_progress'])
        .get();
    const stillOpen = open.docs.find((d) => String(d.data().status) !== 'resubmitted');
    if (stillOpen) {
        return {
            ok: true,
            correctionId: stillOpen.id,
            idempotent: true,
            status: 'correction_required',
        };
    }
    // Cap correction cycles per job (Kanıt ve kalite sistemi §11 abuse guard):
    // an unlimited reopen loop lets a customer indefinitely delay OTP/payout
    // (see evaluateOtpEligibilityPure OPEN_CORRECTION). After MAX_CORRECTION_CYCLES
    // total requests on this job, further ones must go through support/admin
    // (jobs.force_closure), not silently reopen the loop again.
    const priorCycles = await db()
        .collection(JOB_CORRECTIONS)
        .where('jobId', '==', jobId)
        .limit(MAX_CORRECTION_CYCLES)
        .get();
    if (priorCycles.size >= MAX_CORRECTION_CYCLES) {
        throw new https_1.HttpsError('resource-exhausted', 'Bu iş için düzeltme talebi limiti doldu. Lütfen destek ile iletişime geçin.', { code: 'CORRECTION_LIMIT_REACHED' });
    }
    const correctionId = `jcorr_${(0, crypto_1.randomBytes)(8).toString('hex')}`;
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    // The usta's fix did not satisfy the customer: that round ends and a new one
    // starts. It used to be answered "already open", so the usta never heard.
    for (const doc of open.docs) {
        await doc.ref.set({ status: 'closed', closedAt: ts, closedBy: uid, closedReason: 'new_correction_requested' }, { merge: true });
    }
    await db().collection(JOB_CORRECTIONS).doc(correctionId).set({
        correctionId,
        jobId,
        reason,
        requiredItems: items,
        status: 'open',
        requestedBy: uid,
        createdAt: ts,
        isTestData: job.isTestData === true,
        testRunId: job.testRunId ?? null,
        immutableHistory: true,
    });
    const workflow = workflowOf(job);
    await jobRef.set({
        status: 'correction_required',
        activeCorrectionId: correctionId,
        workflow: {
            ...workflow,
            correctionRequired: true,
            activeCorrectionId: correctionId,
            qualityApproved: false,
        },
        qualityApproved: false,
        customerQualityApproved: false,
        updatedAt: ts,
        lastStatusAt: ts,
    }, { merge: true });
    await db().collection(JOB_REVIEWS).doc(`jqr_${(0, crypto_1.randomBytes)(8).toString('hex')}`).set({
        reviewId: `corr_${correctionId}`,
        jobId,
        decision: 'correction_requested',
        reason,
        reviewerUid: uid,
        correctionId,
        createdAt: ts,
        immutable: true,
        isTestData: job.isTestData === true,
        testRunId: job.testRunId ?? null,
    });
    return { ok: true, correctionId, status: 'correction_required', idempotent: false };
});
/** Provider resubmits correction evidence → correction_resubmitted / awaiting review. */
exports.submitJobCorrection = (0, https_1.onCall)(async (request) => {
    const uid = requireAuth(request);
    const jobId = String(request.data?.jobId ?? '').trim();
    const correctionId = String(request.data?.correctionId ?? '').trim();
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli');
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobSnap.data();
    await assertSuperTestBoundary(uid, job);
    const providerId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
    if (providerId !== uid) {
        throw new https_1.HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
    }
    if (String(job.status ?? '') !== 'correction_required') {
        if (String(job.status ?? '') === 'correction_resubmitted') {
            return { ok: true, jobId, status: 'correction_resubmitted', idempotent: true };
        }
        throw new https_1.HttpsError('failed-precondition', 'Düzeltme gönderimi bu aşamada yapılamaz.');
    }
    const activeId = correctionId || String(job.activeCorrectionId ?? '');
    if (!activeId) {
        throw new https_1.HttpsError('failed-precondition', 'Aktif düzeltme talebi yok.');
    }
    const corrRef = db().collection(JOB_CORRECTIONS).doc(activeId);
    const corrSnap = await corrRef.get();
    if (!corrSnap.exists)
        throw new https_1.HttpsError('not-found', 'Düzeltme bulunamadı');
    const corr = corrSnap.data();
    if (String(corr.jobId) !== jobId) {
        throw new https_1.HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
    }
    if (corr.status === 'resubmitted') {
        return { ok: true, correctionId: activeId, idempotent: true };
    }
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const notes = String(request.data?.notes ?? '').trim();
    await corrRef.set({
        status: 'resubmitted',
        resubmittedAt: ts,
        resubmittedBy: uid,
        resubmissionNotes: notes,
        updatedAt: ts,
    }, { merge: true });
    const workflow = workflowOf(job);
    await jobRef.set({
        status: 'correction_resubmitted',
        workflow: {
            ...workflow,
            correctionResubmittedAt: ts,
        },
        updatedAt: ts,
        lastStatusAt: ts,
    }, { merge: true });
    return { ok: true, correctionId: activeId, status: 'correction_resubmitted' };
});
/**
 * Admin-only escape hatch for a job stuck because the customer will not (or
 * cannot) confirm OTP — e.g. an unreachable customer, or a correction loop
 * that hit MAX_CORRECTION_CYCLES. Still requires real, complete evidence and
 * no open blocking incident; only the OTP code and any lingering open
 * correction are bypassed. Reuses the same closure primitives as
 * confirmJobOtp (createFinalDeliveryRecord, revokeOperationalAddressAccess)
 * rather than a second parallel closure workflow.
 */
exports.adminForceCompleteJob = (0, https_1.onCall)({ secrets: [iyzico_config_1.IYZICO_API_KEY, iyzico_config_1.IYZICO_SECRET_KEY, ...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'jobs.force_closure');
    const actorUid = request.auth.uid;
    const jobId = String(request.data?.jobId ?? '').trim();
    const reason = String(request.data?.reason ?? '').trim();
    if (!jobId || reason.length < 10) {
        throw new https_1.HttpsError('invalid-argument', 'jobId ve en az 10 karakterlik bir gerekçe gerekli.');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobSnap.data();
    if (String(job.status ?? '') === 'completed' || job.completedAt != null) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş zaten tamamlandı.');
    }
    const eligibleStatuses = [
        'work_completed',
        'work_completed_waiting_otp',
        'correction_required',
        'correction_resubmitted',
        'otp_pending',
    ];
    if (!eligibleStatuses.includes(String(job.status ?? ''))) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş şu anda zorunlu kapanış için uygun durumda değil.');
    }
    const gateCtx = await loadOtpGateContext(jobId, job);
    if (gateCtx.hasFinalDelivery) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş için teslim kaydı zaten oluşturuldu.', { code: 'DUPLICATE_FINAL_DELIVERY' });
    }
    const evidence = evaluateEvidenceComplete(job, gateCtx.evidenceDocs);
    if (!evidence.ok) {
        throw new https_1.HttpsError('failed-precondition', 'Kanıt tamamlanmadan zorunlu kapanış yapılamaz.', { code: 'EVIDENCE_INCOMPLETE' });
    }
    if (gateCtx.blockingIncidentOpen > 0) {
        throw new https_1.HttpsError('failed-precondition', 'Açık güvenlik olayı varken zorunlu kapanış yapılamaz.', { code: 'BLOCKING_INCIDENT' });
    }
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const openCorrections = await db()
        .collection(JOB_CORRECTIONS)
        .where('jobId', '==', jobId)
        .where('status', 'in', ['open', 'resubmitted', 'in_progress'])
        .get();
    await Promise.all(openCorrections.docs.map((doc) => doc.ref.set({
        status: 'admin_closed',
        adminClosedBy: actorUid,
        adminClosedReason: reason,
        adminClosedAt: ts,
        updatedAt: ts,
    }, { merge: true })));
    const delivery = await createFinalDeliveryRecord({
        jobId,
        job,
        actorUid,
        otpConfirmedBy: actorUid,
    });
    const workflow = workflowOf(job);
    const jobPayload = {
        status: 'completed',
        completedAt: ts,
        completedDate: ts,
        updatedAt: ts,
        lastStatusAt: ts,
        progressPercent: 100,
        finalDeliveryId: delivery.finalDeliveryId,
        operationalAddressRevoked: true,
        workflow: {
            ...workflow,
            otpRequired: true,
            otpConfirmed: true,
            otpUsedAt: ts,
            completedAt: ts,
            finalDeliveryId: delivery.finalDeliveryId,
            otpBypassedByAdmin: true,
            otpBypassReason: reason,
            otpBypassedBy: actorUid,
            otpBypassedAt: ts,
        },
    };
    await jobRef.set(jobPayload, { merge: true });
    const customerId = String(job.customerId ?? job.userId ?? '').trim();
    if (customerId) {
        await (0, notification_engine_1.createNotificationForUser)(customerId, 'reviewRequest', {
            relatedJobId: jobId,
            title: 'Son işinizi değerlendirmek ister misiniz?',
            body: 'İşiniz tamamlandı. Ustanızı puanlayın ve deneyiminizi paylaşın.',
            actionRoute: '/job_detail',
        }, { notificationId: `${customerId}_reviewRequest_${jobId}` }).catch((error) => {
            console.error('ADMIN_FORCE_COMPLETE_REVIEW_NOTIFY_FAILED', { jobId, error });
        });
    }
    const revoked = await revokeOperationalAddressAccess(jobId, {
        ...job,
        ...jobPayload,
    });
    const providerId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
    if (providerId) {
        const lockPayload = {
            activeJobId: firestore_1.FieldValue.delete(),
            isLockedByActiveJob: false,
            lockReason: firestore_1.FieldValue.delete(),
            updatedAt: ts,
        };
        await db().collection('users').doc(providerId).set(lockPayload, { merge: true });
        await db().collection('providers').doc(providerId).set(lockPayload, { merge: true });
    }
    // Staff'ın zorunlu kapattığı gerçek işlerde de hakediş otomatik serbest
    // bırakılır — bkz. confirm_job_otp.ts'teki aynı not (owner kararı,
    // 2026-10-07). autoReleaseIyzicoPaymentForJob zaten mock işleri kendi
    // içinde atlıyor, asla bu kapanışı bloklamaz.
    await (0, iyzico_release_1.autoReleaseIyzicoPaymentForJob)(jobId);
    await db()
        .collection('adminAuditEvents')
        .add({
        actorUid,
        action: 'job_force_completed',
        targetType: 'job',
        targetId: jobId,
        reason,
        correctionsClosed: openCorrections.docs.map((d) => d.id),
        isTestData: job.isTestData === true,
        testRunId: job.testRunId ?? null,
        serverTimestamp: ts,
    });
    console.log('ADMIN_FORCE_COMPLETE_JOB', {
        jobId,
        actorUid,
        correctionsClosed: openCorrections.size,
        addressViewersRevoked: revoked,
    });
    return {
        ok: true,
        jobId,
        status: 'completed',
        finalDeliveryId: delivery.finalDeliveryId,
        correctionsClosed: openCorrections.size,
    };
});
/** Blocking / non-blocking incident hooks for closure. */
exports.createJobIncident = (0, https_1.onCall)(async (request) => {
    const uid = requireAuth(request);
    const jobId = String(request.data?.jobId ?? '').trim();
    const severity = String(request.data?.severity ?? 'medium').trim();
    const blocking = request.data?.blocking === true || severity === 'blocking';
    const summary = String(request.data?.summary ?? '').trim();
    const idempotencyKey = String(request.data?.idempotencyKey ?? '').trim();
    if (!jobId || !summary) {
        throw new https_1.HttpsError('invalid-argument', 'jobId ve summary gerekli.');
    }
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobSnap.data();
    await assertSuperTestBoundary(uid, job);
    const customerId = String(job.customerId ?? job.userId ?? '').trim();
    const providerId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
    if (uid !== customerId && uid !== providerId) {
        throw new https_1.HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
    }
    if (idempotencyKey) {
        const existing = await db()
            .collection(JOB_INCIDENTS)
            .where('jobId', '==', jobId)
            .where('idempotencyKey', '==', idempotencyKey)
            .limit(1)
            .get();
        if (!existing.empty) {
            return {
                ok: true,
                incidentId: existing.docs[0].id,
                idempotent: true,
                blocking: existing.docs[0].data().blocking === true,
            };
        }
    }
    const incidentId = `inc_${(0, crypto_1.randomBytes)(8).toString('hex')}`;
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const revokeAddress = request.data?.revokeAddress === true || blocking;
    await db().collection(JOB_INCIDENTS).doc(incidentId).set({
        incidentId,
        jobId,
        summary,
        severity: blocking ? 'blocking' : severity,
        blocking,
        status: 'open',
        createdBy: uid,
        createdAt: ts,
        idempotencyKey: idempotencyKey || null,
        isTestData: job.isTestData === true,
        testRunId: job.testRunId ?? null,
        immutable: true,
    });
    await db()
        .collection('jobs')
        .doc(jobId)
        .set({
        hasOpenBlockingIncident: blocking,
        activeIncidentId: incidentId,
        updatedAt: ts,
    }, { merge: true });
    let revoked = [];
    if (revokeAddress) {
        revoked = await revokeOperationalAddressAccess(jobId, job);
    }
    return { ok: true, incidentId, blocking, addressRevoked: revoked, idempotent: false };
});
exports.resolveJobIncident = (0, https_1.onCall)(async (request) => {
    const uid = requireAuth(request);
    const incidentId = String(request.data?.incidentId ?? '').trim();
    if (!incidentId)
        throw new https_1.HttpsError('invalid-argument', 'incidentId gerekli');
    const ref = db().collection(JOB_INCIDENTS).doc(incidentId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Olay bulunamadı');
    const incident = snap.data();
    if (String(incident.status) === 'resolved') {
        return { ok: true, incidentId, idempotent: true };
    }
    const jobId = String(incident.jobId ?? '');
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    const job = (jobSnap.data() ?? {});
    await assertSuperTestBoundary(uid, job);
    const customerId = String(job.customerId ?? job.userId ?? '').trim();
    if (uid !== customerId && uid !== String(incident.createdBy ?? '')) {
        throw new https_1.HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
    }
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    await ref.set({
        status: 'resolved',
        resolvedAt: ts,
        resolvedBy: uid,
        resolutionNotes: String(request.data?.notes ?? '').trim(),
    }, { merge: true });
    const stillBlocking = await db()
        .collection(JOB_INCIDENTS)
        .where('jobId', '==', jobId)
        .where('blocking', '==', true)
        .where('status', 'in', ['open', 'investigating'])
        .limit(1)
        .get();
    await db()
        .collection('jobs')
        .doc(jobId)
        .set({
        hasOpenBlockingIncident: !stillBlocking.empty,
        activeIncidentId: stillBlocking.empty ? null : stillBlocking.docs[0].id,
        updatedAt: ts,
    }, { merge: true });
    return {
        ok: true,
        incidentId,
        hasOpenBlockingIncident: !stillBlocking.empty,
    };
});
/** Accept Change Order (customer) — awaiting_payment or activate if zero delta. */
exports.acceptContractChangeOrder = (0, https_1.onCall)(async (request) => {
    const uid = requireAuth(request);
    const changeOrderId = String(request.data?.changeOrderId ?? '').trim();
    if (!changeOrderId) {
        throw new https_1.HttpsError('invalid-argument', 'changeOrderId gerekli');
    }
    const ref = db().collection('contractChangeOrders').doc(changeOrderId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Ek iş kaydı bulunamadı');
    const co = snap.data();
    if (String(co.status) === 'accepted' || String(co.status) === 'activated') {
        return { ok: true, changeOrderId, status: co.status, idempotent: true };
    }
    if (String(co.status) === 'rejected' || String(co.status) === 'cancelled') {
        throw new https_1.HttpsError('failed-precondition', 'İptal/reddedilmiş ek iş kabul edilemez.');
    }
    const parties = Array.isArray(co.requiredPartyUserIds)
        ? co.requiredPartyUserIds.map((x) => String(x))
        : [];
    if (parties.length > 0 && !parties.includes(uid)) {
        throw new https_1.HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
    }
    const oldPrice = Number(co.oldPriceSnapshot?.amount ??
        co.oldPriceSnapshot ??
        0);
    const newPrice = Number(co.newPriceSnapshot?.amount ??
        co.newPriceSnapshot ??
        0);
    const delta = Number.isFinite(newPrice - oldPrice) ? newPrice - oldPrice : 0;
    const needsPayment = delta > 0 && co.isTestData === true;
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const nextStatus = needsPayment ? 'awaiting_mock_payment' : 'accepted';
    await ref.set({
        status: nextStatus,
        acceptedBy: uid,
        acceptedAt: ts,
        priceDelta: delta,
        updatedAt: ts,
    }, { merge: true });
    return {
        ok: true,
        changeOrderId,
        status: nextStatus,
        priceDelta: delta,
        needsMockPayment: needsPayment,
    };
});
/**
 * Real-payment activation — called from the iyzico webhook once a Change
 * Order's price delta is actually captured. Shares the same "resume
 * original job context" write as the mock-payment path below so there is
 * exactly one place a Change Order transitions to activated.
 */
async function applyChangeOrderPaymentSideEffects(params) {
    const { changeOrderId, jobId } = params;
    if (!changeOrderId)
        return;
    const ref = db().collection('contractChangeOrders').doc(changeOrderId);
    const snap = await ref.get();
    if (!snap.exists)
        return;
    const co = snap.data();
    if (String(co.status) === 'activated')
        return;
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    await ref.set({
        status: 'activated',
        paidAt: ts,
        activatedAt: ts,
        updatedAt: ts,
    }, { merge: true });
    const resolvedJobId = jobId || String(co.jobId ?? co.parentJobId ?? '').trim();
    if (resolvedJobId) {
        await db()
            .collection('jobs')
            .doc(resolvedJobId)
            .set({
            activeChangeOrderId: changeOrderId,
            changeOrderActivatedAt: ts,
            updatedAt: ts,
        }, { merge: true });
    }
}
/** Strict Super Test mock payment + activate Change Order once. */
exports.activateContractChangeOrderMockPayment = (0, https_1.onCall)(async (request) => {
    const uid = requireAuth(request);
    const changeOrderId = String(request.data?.changeOrderId ?? '').trim();
    if (!changeOrderId) {
        throw new https_1.HttpsError('invalid-argument', 'changeOrderId gerekli');
    }
    const ref = db().collection('contractChangeOrders').doc(changeOrderId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Ek iş kaydı bulunamadı');
    const co = snap.data();
    if (String(co.status) === 'activated') {
        return { ok: true, changeOrderId, status: 'activated', idempotent: true };
    }
    if (String(co.status) !== 'awaiting_mock_payment' &&
        String(co.status) !== 'accepted') {
        throw new https_1.HttpsError('failed-precondition', 'Ek iş ödemesi bu durumda yapılamaz.');
    }
    if (co.isTestData !== true) {
        throw new https_1.HttpsError('failed-precondition', 'Gerçek ödeme bu aşamada kullanılamaz.');
    }
    const parties = Array.isArray(co.requiredPartyUserIds)
        ? co.requiredPartyUserIds.map((x) => String(x))
        : [];
    if (parties.length > 0 && !parties.includes(uid)) {
        throw new https_1.HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
    }
    if (co.mockPaymentCompleted === true) {
        await ref.set({ status: 'activated', updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp() }, { merge: true });
        return { ok: true, changeOrderId, status: 'activated', idempotent: true };
    }
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    await ref.set({
        status: 'activated',
        mockPaymentCompleted: true,
        mockPaymentCompletedAt: ts,
        mockPaymentCompletedBy: uid,
        activatedAt: ts,
        activatedBy: uid,
        updatedAt: ts,
    }, { merge: true });
    // Resume original job context once — never invent a second project.
    const jobId = String(co.jobId ?? co.parentJobId ?? '').trim();
    if (jobId) {
        await db()
            .collection('jobs')
            .doc(jobId)
            .set({
            activeChangeOrderId: changeOrderId,
            changeOrderActivatedAt: ts,
            updatedAt: ts,
        }, { merge: true });
    }
    return { ok: true, changeOrderId, status: 'activated', idempotent: false };
});
exports.rejectContractChangeOrder = (0, https_1.onCall)(async (request) => {
    const uid = requireAuth(request);
    const changeOrderId = String(request.data?.changeOrderId ?? '').trim();
    if (!changeOrderId) {
        throw new https_1.HttpsError('invalid-argument', 'changeOrderId gerekli');
    }
    const ref = db().collection('contractChangeOrders').doc(changeOrderId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Ek iş kaydı bulunamadı');
    const co = snap.data();
    if (String(co.status) === 'rejected' || String(co.status) === 'cancelled') {
        return { ok: true, changeOrderId, status: co.status, idempotent: true };
    }
    if (String(co.status) === 'activated') {
        throw new https_1.HttpsError('failed-precondition', 'Aktifleştirilmiş ek iş reddedilemez.');
    }
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    await ref.set({
        status: 'rejected',
        rejectedBy: uid,
        rejectedAt: ts,
        updatedAt: ts,
    }, { merge: true });
    return { ok: true, changeOrderId, status: 'rejected' };
});
/** Mock cancellation/refund state only — never invent production refund success. */
exports.markJobCancellationMockState = (0, https_1.onCall)(async (request) => {
    const uid = requireAuth(request);
    const jobId = String(request.data?.jobId ?? '').trim();
    const refundMockStatus = String(request.data?.refundMockStatus ?? 'mock_pending_review').trim();
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli');
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobSnap.data();
    await assertSuperTestBoundary(uid, job);
    if (job.isTestData !== true) {
        throw new https_1.HttpsError('failed-precondition', 'Üretim iptal/iade akışı bu aşamada kullanılamaz.');
    }
    const customerId = String(job.customerId ?? job.userId ?? '').trim();
    if (customerId !== uid) {
        throw new https_1.HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
    }
    if (String(job.status) === 'cancelled' && job.cancellationMockRecorded === true) {
        return { ok: true, jobId, idempotent: true, refundMockStatus: job.refundMockStatus };
    }
    const allowedStatuses = new Set([
        'waiting_offers',
        'offer_received',
        'payment_pending',
        'offer_accepted',
        'payment_received',
    ]);
    if (!allowedStatuses.has(String(job.status ?? ''))) {
        throw new https_1.HttpsError('failed-precondition', 'Bu aşamada iptal işlemi yapılamaz veya iş kapanışı sahte tamamlanamaz.');
    }
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    await jobRef.set({
        status: 'cancelled',
        cancelledAt: ts,
        cancelledBy: uid,
        cancelReason: String(request.data?.reason ?? 'mock_cancel'),
        cancellationMockRecorded: true,
        refundMockStatus,
        // Never claim production refund success.
        refundProductionStatus: 'not_applicable_phase10_mock',
        updatedAt: ts,
        lastStatusAt: ts,
    }, { merge: true });
    await revokeOperationalAddressAccess(jobId, job);
    return { ok: true, jobId, refundMockStatus, status: 'cancelled' };
});
exports.__phase10TestHooks = {
    evaluateOtpEligibilityPure,
    evaluateEvidenceComplete,
    trMessage,
    MAX_OTP_ATTEMPTS: job_otp_delivery_1.MAX_OTP_ATTEMPTS,
    FINAL_DELIVERIES,
    JOB_CORRECTIONS,
    JOB_INCIDENTS,
    JOB_EVIDENCE,
};
