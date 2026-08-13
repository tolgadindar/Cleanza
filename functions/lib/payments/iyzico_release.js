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
exports.approveIyzicoProviderRelease = void 0;
exports.approveIyzicoProviderReleaseHandler = approveIyzicoProviderReleaseHandler;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const iyzico_client_1 = require("./iyzico_client");
const iyzico_config_1 = require("./iyzico_config");
const payment_verification_1 = require("./payment_verification");
const provider_finance_private_1 = require("./provider_finance_private");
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
async function approveIyzicoProviderReleaseHandler(request) {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const actorUid = request.auth.uid;
    const { paymentId, ref, payment, jobId, job } = await resolvePaymentContext(request);
    if (payment.state === 'provider_release_approved') {
        return { ok: true, state: payment.state, idempotent: true };
    }
    try {
        (0, payment_verification_1.assertProviderReleaseActor)(job, payment, actorUid);
        (0, payment_verification_1.validatePaymentRecordForJob)({
            paymentId,
            payment,
            jobId,
            job,
            purpose: 'release',
        });
    }
    catch (error) {
        if (error instanceof payment_verification_1.PaymentVerificationError) {
            if (error.code === 'PROVIDER_NOT_ASSIGNED') {
                throw new https_1.HttpsError('permission-denied', 'Bu ödeme için yetkiniz yok.');
            }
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
    if (financeData.legalStatus === 'PERSONAL_NON_TAXPAYER') {
        const voucherId = `${actorUid}_${jobId}_${paymentId}`;
        const voucher = await db().collection('expenseVouchersPrivate').doc(voucherId).get();
        if (!voucher.exists || voucher.data()?.state !== 'payment_authorized') {
            throw new https_1.HttpsError('failed-precondition', 'Onaylı gider pusulası olmadan ödeme bırakılamaz.');
        }
    }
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
exports.approveIyzicoProviderRelease = (0, https_1.onCall)({ secrets: [iyzico_config_1.IYZICO_API_KEY, iyzico_config_1.IYZICO_SECRET_KEY], enforceAppCheck: true }, approveIyzicoProviderReleaseHandler);
