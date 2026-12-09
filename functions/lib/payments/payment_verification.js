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
exports.verifyIyzicoPaymentForJob = exports.PaymentVerificationError = exports.RELEASE_BLOCKED_PAYMENT_STATES = exports.DISPLAY_ELIGIBLE_PAYMENT_STATES = exports.RELEASE_ELIGIBLE_PAYMENT_STATES = exports.PAYMENT_PROVIDER_IYZICO = void 0;
exports.jobOtpConfirmed = jobOtpConfirmed;
exports.assertJobClosureForRelease = assertJobClosureForRelease;
exports.assertJobClosureForReleaseWithHolds = assertJobClosureForReleaseWithHolds;
exports.assertProviderReleaseActor = assertProviderReleaseActor;
exports.validatePaymentRecordForJob = validatePaymentRecordForJob;
exports.verifyIyzicoPaymentForJobHandler = verifyIyzicoPaymentForJobHandler;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
exports.PAYMENT_PROVIDER_IYZICO = 'iyzico';
exports.RELEASE_ELIGIBLE_PAYMENT_STATES = new Set([
    'paid_held',
    'release_pending',
]);
exports.DISPLAY_ELIGIBLE_PAYMENT_STATES = new Set([
    'paid_held',
    'release_pending',
    'provider_release_approved',
]);
exports.RELEASE_BLOCKED_PAYMENT_STATES = new Set([
    'fraud_review',
    'cancelled',
    'refunded',
    'failed',
    'initialization_pending',
    'awaiting_customer_payment',
    'verification_pending',
    'refund_pending',
    'release_failed',
]);
class PaymentVerificationError extends Error {
    constructor(code, message) {
        super(message ?? code);
        this.code = code;
        this.name = 'PaymentVerificationError';
    }
}
exports.PaymentVerificationError = PaymentVerificationError;
function readString(value) {
    return String(value ?? '').trim();
}
function jobOtpConfirmed(job) {
    const workflow = (job.workflow ?? {});
    return (job.otpConfirmedAt != null ||
        job.otpVerified === true ||
        job.otpConfirmed === true ||
        workflow.otpConfirmed === true ||
        workflow.customerOtpConfirmedAt != null);
}
function assertJobClosureForRelease(job, deliveryExists, hasOpenCorrections) {
    if (hasOpenCorrections) {
        throw new PaymentVerificationError('OPEN_CORRECTIONS', 'Açık düzeltme varken ödeme bırakılamaz.');
    }
    if (!deliveryExists) {
        throw new PaymentVerificationError('MISSING_FINAL_DELIVERY', 'Final teslimat kaydı bulunamadı.');
    }
    const status = readString(job.status);
    if (job.completedAt == null && status !== 'completed') {
        throw new PaymentVerificationError('JOB_NOT_CLOSED', 'İş kapanmadan ödeme bırakılamaz.');
    }
    // Ürün + montaj siparişi (yalnız jobKind 'product_install'): montajdan
    // sonra 3 gün itirazsız geçerse sistem tamamlar (autoConfirmedAt). Diğer
    // tüm işlerde OTP kapısı aynen geçerli.
    const productAutoConfirmed = readString(job.jobKind) === 'product_install' && job.autoConfirmedAt != null;
    if (!jobOtpConfirmed(job) && !productAutoConfirmed) {
        throw new PaymentVerificationError('OTP_NOT_CONFIRMED', 'OTP onayı tamamlanmadan ödeme bırakılamaz.');
    }
    if (readString(job.paymentStage) === 'dispute') {
        throw new PaymentVerificationError('JOB_IN_DISPUTE', 'İtiraz açıkken ödeme bırakılamaz.');
    }
}
async function assertJobClosureForReleaseWithHolds(job, deliveryExists, hasOpenCorrections, jobId, paymentId) {
    assertJobClosureForRelease(job, deliveryExists, hasOpenCorrections);
    const { getActiveReleaseHolds } = await Promise.resolve().then(() => __importStar(require('../marketplace/dispute_release_holds')));
    const holds = await getActiveReleaseHolds(jobId, paymentId);
    if (holds.length > 0) {
        throw new PaymentVerificationError('RELEASE_HOLD_ACTIVE', 'Ödeme serbest bırakma beklemesi aktif.');
    }
}
function assertProviderReleaseActor(job, payment, actorUid) {
    const providerId = readString(job.acceptedProviderId ?? job.providerId ?? payment.providerId);
    if (!providerId || providerId !== actorUid) {
        throw new PaymentVerificationError('PROVIDER_NOT_ASSIGNED', 'Bu ödeme için yetkiniz yok.');
    }
}
function validatePaymentRecordForJob(input) {
    const paymentId = readString(input.paymentId);
    const jobId = readString(input.jobId);
    if (!paymentId)
        throw new PaymentVerificationError('MISSING_PAYMENT_ID');
    if (!jobId)
        throw new PaymentVerificationError('MISSING_JOB_ID');
    const paymentJobId = readString(input.payment.jobId);
    if (!paymentJobId || paymentJobId !== jobId) {
        throw new PaymentVerificationError('PAYMENT_JOB_MISMATCH');
    }
    const jobPaymentIntentId = readString(input.job.paymentIntentId);
    if (!jobPaymentIntentId || jobPaymentIntentId !== paymentId) {
        throw new PaymentVerificationError('PAYMENT_INTENT_MISMATCH');
    }
    const jobProvider = readString(input.job.paymentProvider).toLowerCase();
    if (jobProvider !== exports.PAYMENT_PROVIDER_IYZICO) {
        throw new PaymentVerificationError('JOB_PROVIDER_MISMATCH');
    }
    const paymentProvider = readString(input.payment.provider ?? exports.PAYMENT_PROVIDER_IYZICO).toLowerCase();
    if (paymentProvider !== exports.PAYMENT_PROVIDER_IYZICO) {
        throw new PaymentVerificationError('PAYMENT_PROVIDER_MISMATCH');
    }
    const acceptedOfferId = readString(input.job.acceptedOfferId ?? input.job.selectedOfferId);
    const paymentOfferId = readString(input.payment.offerId);
    if (!acceptedOfferId || !paymentOfferId || acceptedOfferId !== paymentOfferId) {
        throw new PaymentVerificationError('OFFER_MISMATCH');
    }
    const jobProviderId = readString(input.job.acceptedProviderId ?? input.job.providerId);
    const paymentProviderId = readString(input.payment.providerId);
    if (!jobProviderId || !paymentProviderId || jobProviderId !== paymentProviderId) {
        throw new PaymentVerificationError('PROVIDER_IDENTITY_MISMATCH');
    }
    const state = readString(input.payment.state).toLowerCase();
    if (!state)
        throw new PaymentVerificationError('MISSING_PAYMENT_STATE');
    if (exports.RELEASE_BLOCKED_PAYMENT_STATES.has(state)) {
        throw new PaymentVerificationError('INCOMPATIBLE_PAYMENT_STATE');
    }
    if (input.purpose === 'release') {
        if (state === 'provider_release_approved') {
            throw new PaymentVerificationError('ALREADY_RELEASED');
        }
        if (!exports.RELEASE_ELIGIBLE_PAYMENT_STATES.has(state)) {
            throw new PaymentVerificationError('RELEASE_STATE_NOT_ELIGIBLE');
        }
    }
    else if (input.purpose === 'display' && !exports.DISPLAY_ELIGIBLE_PAYMENT_STATES.has(state)) {
        throw new PaymentVerificationError('DISPLAY_STATE_NOT_ELIGIBLE');
    }
    return {
        paymentIntentId: paymentId,
        state,
        offerId: paymentOfferId,
        providerId: paymentProviderId,
    };
}
const db = () => admin.firestore();
function toHttpsError(error) {
    if (error instanceof PaymentVerificationError) {
        switch (error.code) {
            case 'PROVIDER_NOT_ASSIGNED':
                return new https_1.HttpsError('permission-denied', 'Bu ödeme için yetkiniz yok.');
            case 'MISSING_PAYMENT_ID':
            case 'MISSING_JOB_ID':
            case 'PAYMENT_JOB_MISMATCH':
            case 'PAYMENT_INTENT_MISMATCH':
            case 'JOB_PROVIDER_MISMATCH':
            case 'PAYMENT_PROVIDER_MISMATCH':
            case 'OFFER_MISMATCH':
            case 'PROVIDER_IDENTITY_MISMATCH':
            case 'MISSING_PAYMENT_STATE':
            case 'INCOMPATIBLE_PAYMENT_STATE':
            case 'RELEASE_STATE_NOT_ELIGIBLE':
            case 'DISPLAY_STATE_NOT_ELIGIBLE':
            case 'ALREADY_RELEASED':
                return new https_1.HttpsError('failed-precondition', 'Ödeme kaydı doğrulanamadı.');
            default:
                return new https_1.HttpsError('failed-precondition', 'Ödeme kaydı doğrulanamadı.');
        }
    }
    if (error instanceof https_1.HttpsError)
        return error;
    return new https_1.HttpsError('failed-precondition', 'Ödeme kaydı doğrulanamadı.');
}
async function verifyIyzicoPaymentForJobHandler(request) {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const jobId = readString(request.data?.jobId);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'İş bilgisi zorunludur.');
    const purpose = (readString(request.data?.purpose) || 'display');
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    const job = jobSnap.data() ?? {};
    const actorUid = request.auth.uid;
    const customerId = readString(job.customerId ?? job.userId);
    const providerId = readString(job.acceptedProviderId ?? job.providerId);
    if (![customerId, providerId].includes(actorUid)) {
        throw new https_1.HttpsError('permission-denied', 'Bu iş için yetkiniz yok.');
    }
    const paymentIntentId = readString(job.paymentIntentId);
    if (!paymentIntentId)
        throw new https_1.HttpsError('failed-precondition', 'Ödeme kaydı bulunamadı.');
    const paymentSnap = await db().collection('payments').doc(paymentIntentId).get();
    if (!paymentSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ödeme kaydı bulunamadı.');
    try {
        const verified = validatePaymentRecordForJob({
            paymentId: paymentIntentId,
            payment: paymentSnap.data() ?? {},
            jobId,
            job,
            purpose,
        });
        return {
            valid: true,
            jobId,
            paymentIntentId: verified.paymentIntentId,
            offerId: verified.offerId,
            providerId: verified.providerId,
            state: verified.state,
            purpose,
        };
    }
    catch (error) {
        throw toHttpsError(error);
    }
}
exports.verifyIyzicoPaymentForJob = (0, https_1.onCall)({ enforceAppCheck: true }, verifyIyzicoPaymentForJobHandler);
