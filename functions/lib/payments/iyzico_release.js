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
exports.adminReleaseJobPayout = exports.approveIyzicoProviderRelease = void 0;
exports.approveIyzicoProviderReleaseHandler = approveIyzicoProviderReleaseHandler;
exports.autoReleaseIyzicoPaymentForJob = autoReleaseIyzicoPaymentForJob;
exports.releasePayoutBeforeReply = releasePayoutBeforeReply;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const iyzico_client_1 = require("./iyzico_client");
const iyzico_config_1 = require("./iyzico_config");
const payment_verification_1 = require("./payment_verification");
const provider_finance_private_1 = require("./provider_finance_private");
const staff_permissions_1 = require("../admin/staff_permissions");
const db = () => admin.firestore();
function readString(value) {
    return String(value ?? '').trim();
}
async function resolvePaymentContext(request) {
    let paymentId = readString(request.data?.paymentIntentId);
    const jobIdInput = readString(request.data?.jobId);
    if (!paymentId && jobIdInput) {
        const jobSnap = await db().collection('jobs').doc(jobIdInput).get();
        if (!jobSnap.exists)
            throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
        paymentId = readString(jobSnap.data()?.paymentIntentId);
    }
    if (!paymentId)
        throw new https_1.HttpsError('invalid-argument', 'Ödeme kaydı zorunludur.');
    const ref = db().collection('payments').doc(paymentId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Ödeme kaydı bulunamadı.');
    const payment = snap.data() ?? {};
    const jobId = readString(payment.jobId);
    if (!jobId)
        throw new https_1.HttpsError('failed-precondition', 'Ödeme kaydı doğrulanamadı.');
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    return { paymentId, ref, payment, jobId, job: jobSnap.data() ?? {} };
}
/**
 * Core release logic, shared by the provider-initiated callable below and
 * [autoReleaseIyzicoPaymentForJob] (system-initiated right after a real job
 * completes — 2026-10-07, owner decision: payout must not wait on the
 * provider finding and tapping a manual "release" button, which turned out
 * to not even be wired up in the app). Caller has already established WHO is
 * authorized to act as the provider (an authenticated request for the
 * callable, the job's own acceptedProviderId for the automatic path) — this
 * function only re-validates the payment/job data itself, never skips a
 * safety check (finance profile approval, open corrections/disputes,
 * expense voucher for personal non-taxpayers).
 */
async function releaseIyzicoPaymentCore(params) {
    const { paymentId, ref, payment, jobId, job, actorUid } = params;
    if (payment.state === 'provider_release_approved') {
        return { ok: true, state: payment.state, idempotent: true };
    }
    try {
        (0, payment_verification_1.validatePaymentRecordForJob)({ paymentId, payment, jobId, job, purpose: 'release' });
    }
    catch (error) {
        if (error instanceof payment_verification_1.PaymentVerificationError) {
            throw new https_1.HttpsError('failed-precondition', 'Ödeme kaydı doğrulanamadı.');
        }
        throw error;
    }
    const finance = await db().collection('providerFinancePrivate').doc(actorUid).get();
    if (!finance.exists)
        throw new https_1.HttpsError('failed-precondition', 'Ödeme hesabı bilgileri eksik.');
    if (payment.isTestData === true) {
        (0, provider_finance_private_1.assertPrivateFinanceIsolation)(finance.data() ?? {}, actorUid, String(payment.testRunId ?? ''));
    }
    else {
        (0, provider_finance_private_1.assertLiveFinanceOwnership)(finance.data() ?? {}, actorUid);
    }
    const financeData = finance.data() ?? {};
    if (!(0, provider_finance_private_1.isApprovedFinanceProfile)(financeData)) {
        throw new https_1.HttpsError('failed-precondition', 'Ödeme profili muhasebe onayı bekliyor.');
    }
    const [deliverySnap, correctionSnap] = await Promise.all([
        db().collection('finalDeliveries').where('jobId', '==', jobId).limit(1).get(),
        db().collection('jobCorrections').where('jobId', '==', jobId).where('status', 'in', ['open', 'resubmitted', 'in_progress']).limit(1).get(),
    ]);
    try {
        await (0, payment_verification_1.assertJobClosureForReleaseWithHolds)(job, !deliverySnap.empty, !correctionSnap.empty, jobId, paymentId);
    }
    catch (error) {
        if (error instanceof payment_verification_1.PaymentVerificationError) {
            throw new https_1.HttpsError('failed-precondition', error.message);
        }
        throw error;
    }
    // Owner kararı (2026-10-07): gider pusulası artık ödeme bırakmanın ÖN
    // KOŞULU değil — para serbest bırakılır, pusula muhasebe tarafından uygun
    // bir günde (expense_voucher.ts'teki normal draft->...->payment_authorized
    // akışıyla) ayrıca kesilir. PERSONAL_NON_TAXPAYER ustaya ödeme yapılırken
    // gider pusulasının Türk vergi mevzuatına göre gerekliliği hâlâ geçerli —
    // bu sadece ZAMANLAMAYI değiştiriyor (önce öde, pusulayı sonra kes),
    // yükümlülüğü kaldırmıyor. Pusulasız kalan ödemeleri takip etmek
    // muhasebenin sorumluluğunda.
    const paymentTransactionId = readString(payment.paymentTransactionId);
    if (!paymentTransactionId) {
        throw new https_1.HttpsError('failed-precondition', 'iyzico işlem kırılımı doğrulanamadı.');
    }
    const config = (0, iyzico_config_1.readIyzicoConfig)();
    (0, iyzico_config_1.assertIyzicoConfigured)(config);
    const paymentEnvironment = (0, iyzico_config_1.assertIyzicoEnvironmentForRecord)(config, payment.isTestData === true, payment.environment);
    await ref.update({ state: 'release_pending', updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    try {
        const client = (0, iyzico_client_1.createIyzicoClient)(config);
        const result = await (0, iyzico_client_1.callIyzico)(client.approval.create.bind(client.approval), {
            locale: 'tr',
            conversationId: `release_${paymentId}`,
            paymentTransactionId,
        });
        if (result.status !== 'success')
            throw new Error('approval_failed');
        const now = admin.firestore.FieldValue.serverTimestamp();
        await ref.update({ state: 'provider_release_approved', releasedAt: now, updatedAt: now });
        await db().collection('jobs').doc(jobId).set({
            paymentState: 'provider_release_approved',
            paymentStage: 'released',
            updatedAt: now,
        }, { merge: true });
        await db().collection('paymentAuditEvents').add({
            paymentIntentId: paymentId,
            eventType: 'provider_release_approved',
            environment: paymentEnvironment,
            createdAt: now,
        });
        return { ok: true, state: 'provider_release_approved', idempotent: false };
    }
    catch (_) {
        await ref.update({
            state: 'release_failed',
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        throw new https_1.HttpsError('unavailable', 'Ödeme aktarımı tamamlanamadı. Daha sonra tekrar deneyin.');
    }
}
async function approveIyzicoProviderReleaseHandler(request) {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const actorUid = request.auth.uid;
    const { paymentId, ref, payment, jobId, job } = await resolvePaymentContext(request);
    try {
        (0, payment_verification_1.assertProviderReleaseActor)(job, payment, actorUid);
    }
    catch (error) {
        if (error instanceof payment_verification_1.PaymentVerificationError && error.code === 'PROVIDER_NOT_ASSIGNED') {
            throw new https_1.HttpsError('permission-denied', 'Bu ödeme için yetkiniz yok.');
        }
        throw error;
    }
    return releaseIyzicoPaymentCore({ paymentId, ref, payment, jobId, job, actorUid });
}
/**
 * System-initiated payout release, called right after a real (non-mock) job
 * reaches `completed` (confirmJobOtp, adminForceCompleteJob) — owner
 * decision 2026-10-07: payout must not wait on a manual provider tap.
 * Never throws: any failure (profile not approved, open correction, iyzico
 * error) leaves the payment at `paid_held`/`release_failed`, visible and
 * actionable in the CRM "Hakedişler" tab, and logs once instead of
 * breaking the job-completion response the customer/provider are waiting on.
 */
async function autoReleaseIyzicoPaymentForJob(jobId) {
    try {
        const jobSnap = await db().collection('jobs').doc(jobId).get();
        if (!jobSnap.exists)
            return;
        const job = jobSnap.data() ?? {};
        if (job.isMockPayment === true)
            return; // mock jobs already auto-release in confirmJobOtp.
        const paymentId = readString(job.paymentIntentId);
        if (!paymentId)
            return;
        const ref = db().collection('payments').doc(paymentId);
        const snap = await ref.get();
        if (!snap.exists)
            return;
        const payment = snap.data() ?? {};
        if (payment.state !== 'paid_held')
            return; // already released/pending/failed — don't retrigger.
        const providerId = readString(job.acceptedProviderId ?? job.providerId ?? payment.providerId);
        if (!providerId)
            return;
        await releaseIyzicoPaymentCore({ paymentId, ref, payment, jobId, job, actorUid: providerId });
        console.log('AUTO_RELEASE_IYZICO_SUCCESS', { jobId, paymentId, providerId });
    }
    catch (error) {
        console.error('AUTO_RELEASE_IYZICO_FAILED', {
            jobId,
            message: error?.message ?? String(error),
            code: error?.code,
        });
    }
}
const PAYOUT_WAIT_MS = 20000;
/**
 * For the callables that close a job. They must declare the iyzico secrets and
 * wait for this: work left running after the reply gets no CPU. A slow iyzico
 * holds the reply for 20 seconds at most; the payout is then retried by staff
 * in the CRM "Hakedişler" tab like any other failure.
 */
async function releasePayoutBeforeReply(jobId) {
    let timer;
    await Promise.race([
        autoReleaseIyzicoPaymentForJob(jobId),
        new Promise((resolve) => {
            timer = setTimeout(resolve, PAYOUT_WAIT_MS);
        }),
    ]);
    clearTimeout(timer);
}
exports.approveIyzicoProviderRelease = (0, https_1.onCall)({ secrets: [iyzico_config_1.IYZICO_API_KEY, iyzico_config_1.IYZICO_SECRET_KEY], enforceAppCheck: true }, approveIyzicoProviderReleaseHandler);
/**
 * Staff release for a job that completed BEFORE the automatic-release wiring
 * went live (2026-10-07) — reuses the exact same checks as the automatic
 * path (releaseIyzicoPaymentCore), just manually triggered for one jobId by
 * a `jobs.force_closure`-permitted staff member instead of the completion
 * event. Never a shortcut around finance-profile/correction/dispute gates.
 */
exports.adminReleaseJobPayout = (0, https_1.onCall)({ secrets: [iyzico_config_1.IYZICO_API_KEY, iyzico_config_1.IYZICO_SECRET_KEY], enforceAppCheck: true }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'jobs.force_closure');
    const jobId = readString(request.data?.jobId);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli.');
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    const job = jobSnap.data() ?? {};
    if (job.isMockPayment === true) {
        throw new https_1.HttpsError('failed-precondition', 'Test (mock) ödeme — manuel serbest bırakma gerekmez.');
    }
    const paymentId = readString(job.paymentIntentId);
    if (!paymentId)
        throw new https_1.HttpsError('failed-precondition', 'Bu işe bağlı ödeme kaydı yok.');
    const ref = db().collection('payments').doc(paymentId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Ödeme kaydı bulunamadı.');
    const payment = snap.data() ?? {};
    const providerId = readString(job.acceptedProviderId ?? job.providerId ?? payment.providerId);
    if (!providerId)
        throw new https_1.HttpsError('failed-precondition', 'İşe atanmış usta bulunamadı.');
    return releaseIyzicoPaymentCore({ paymentId, ref, payment, jobId, job, actorUid: providerId });
});
