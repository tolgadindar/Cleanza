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
exports.db = void 0;
exports.turkishStatusLabel = turkishStatusLabel;
exports.resolveClientIp = resolveClientIp;
exports.findPaymentByIyzicoToken = findPaymentByIyzicoToken;
exports.applyPaidJobSideEffects = applyPaidJobSideEffects;
exports.linkVerifiedPaymentToJob = linkVerifiedPaymentToJob;
exports.markJobPaid = markJobPaid;
exports.verifyCheckoutToken = verifyCheckoutToken;
exports.paymentResponsePayload = paymentResponsePayload;
const admin = __importStar(require("firebase-admin"));
const iyzico_client_1 = require("./iyzico_client");
const phase12_domain_1 = require("./phase12_domain");
const db = () => admin.firestore();
exports.db = db;
function turkishStatusLabel(status) {
    switch (status) {
        case 'paid':
            return 'Ödeme başarıyla tamamlandı.';
        case 'failed':
            return 'Ödeme başarısız oldu.';
        case 'cancelled':
            return 'Ödeme iptal edildi.';
        case 'refunded':
            return 'Ödeme iade edildi.';
        case 'pending':
        default:
            return 'Ödeme Bekleniyor';
    }
}
function resolveClientIp(rawRequest) {
    const forwarded = rawRequest?.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
        return forwarded.split(',')[0].trim();
    }
    return rawRequest?.ip ?? '85.34.78.112';
}
async function findPaymentByIyzicoToken(token) {
    const snap = await (0, exports.db)()
        .collection('payments')
        .where('iyzicoToken', '==', token)
        .limit(1)
        .get();
    if (snap.empty)
        return null;
    return snap.docs[0];
}
async function applyPaidJobSideEffects(params) {
    const { jobId, providerId, offerId, purpose, amount, providerAmount } = params;
    const jobDoc = await (0, exports.db)().collection('jobs').doc(jobId).get();
    const job = jobDoc.data();
    if (job?.isPaid === true ||
        job?.paymentStatus === 'odemeAlindi' ||
        job?.paymentStatus === 'paid') {
        return;
    }
    if (job?.organizationId) {
        await consumeCorporateBudgetReservation({
            jobId,
            organizationId: String(job.organizationId),
            finalAmount: amount ?? providerAmount ?? 0,
        });
    }
    if (purpose === 'offer_accept' && providerId) {
        await acceptOfferAfterPayment({
            jobId,
            providerId,
            offerId,
            agreedPrice: providerAmount,
        });
        return;
    }
    await markJobPaid(jobId, providerId);
}
/**
 * P1: real iyzico payment webhook counterpart to markCorporateMockPayment's
 * reservation consumption — a corporate job's budget reservation was created
 * at approval time against job.estimatedAmount; once the job is actually
 * paid, replace it with the real gross amount so cumulative budget totals
 * (see corporate_recurring_system.ts assertCumulativeBudget) reflect what
 * was truly spent, not the original estimate. Budget LIMITS are enforced
 * earlier, before checkout is initiated (iyzico_checkout.ts) — money has
 * already moved by the time this webhook fires, so this step only reconciles
 * bookkeeping and never rejects the payment.
 */
async function consumeCorporateBudgetReservation(params) {
    const { jobId, organizationId, finalAmount } = params;
    const reservationId = `bres_${jobId}`;
    await (0, exports.db)()
        .collection('corporateBudgetReservations')
        .doc(reservationId)
        .set({
        reservationId,
        organizationId,
        jobId,
        amount: finalAmount,
        status: 'consumed',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
}
async function acceptOfferAfterPayment(params) {
    const { jobId, providerId, offerId, agreedPrice } = params;
    const batch = (0, exports.db)().batch();
    let resolvedOfferId = offerId;
    let resolvedPrice = agreedPrice;
    if (!resolvedOfferId) {
        const offerSnap = await (0, exports.db)()
            .collection('offers')
            .where('jobId', '==', jobId)
            .where('providerId', '==', providerId)
            .where('status', '==', 'pending')
            .limit(1)
            .get();
        if (!offerSnap.empty) {
            resolvedOfferId = offerSnap.docs[0].id;
            const offerPrice = Number(offerSnap.docs[0].data()?.providerAmount ??
                offerSnap.docs[0].data()?.price ??
                0);
            if (resolvedPrice == null && offerPrice > 0) {
                resolvedPrice = offerPrice;
            }
        }
    }
    if (resolvedOfferId) {
        const offersSnap = await (0, exports.db)()
            .collection('offers')
            .where('jobId', '==', jobId)
            .get();
        for (const doc of offersSnap.docs) {
            batch.update(doc.ref, {
                status: doc.id === resolvedOfferId ? 'accepted' : 'rejected',
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
        }
    }
    const jobUpdate = {
        providerId,
        paymentStatus: 'odemeAlindi',
        isPaid: true,
        paidAt: admin.firestore.FieldValue.serverTimestamp(),
        paymentStage: 'inProgress',
        addressLocked: false,
        fullAddressHidden: false,
        addressHiddenUntilPayment: false,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        lastStatusAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    if (resolvedOfferId) {
        jobUpdate.acceptedProviderId = providerId;
        jobUpdate.acceptedOfferId = resolvedOfferId;
        jobUpdate.offerStatus = 'offerAccepted';
        jobUpdate.status = 'payment_received';
    }
    if (resolvedPrice != null && resolvedPrice > 0) {
        jobUpdate.agreedPrice = resolvedPrice;
    }
    batch.update((0, exports.db)().collection('jobs').doc(jobId), jobUpdate);
    await batch.commit();
}
async function linkVerifiedPaymentToJob(params) {
    const jobRef = (0, exports.db)().collection('jobs').doc(params.jobId);
    await (0, exports.db)().runTransaction(async (transaction) => {
        const snap = await transaction.get(jobRef);
        if (!snap.exists)
            return;
        const decision = (0, phase12_domain_1.resolvePaymentJobLinkage)(snap.data() ?? {}, {
            paymentIntentId: params.paymentIntentId,
            paymentState: params.paymentState,
        });
        if (decision === 'noop')
            return;
        transaction.set(jobRef, {
            paymentProvider: 'iyzico',
            paymentIntentId: params.paymentIntentId,
            paymentState: params.paymentState,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
    });
}
async function markJobPaid(jobId, providerId) {
    const update = {
        paymentStatus: 'odemeAlindi',
        isPaid: true,
        paidAt: admin.firestore.FieldValue.serverTimestamp(),
        paymentStage: 'inProgress',
        addressLocked: false,
        fullAddressHidden: false,
        addressHiddenUntilPayment: false,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        lastStatusAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    if (providerId) {
        update.providerId = providerId;
    }
    await (0, exports.db)().collection('jobs').doc(jobId).update(update);
}
async function verifyCheckoutToken(params) {
    const Iyzipay = require('iyzipay');
    return (0, iyzico_client_1.retrieveCheckoutForm)(params.client, {
        locale: Iyzipay.LOCALE.TR,
        conversationId: params.conversationId,
        token: params.token,
    });
}
function paymentResponsePayload(paymentId, data) {
    return {
        paymentId,
        id: paymentId,
        userId: data.userId,
        customerId: data.customerId,
        jobId: data.jobId,
        providerId: data.providerId ?? null,
        amount: data.amount,
        currency: data.currency ?? 'TRY',
        provider: data.provider ?? 'iyzico',
        status: data.status ?? 'pending',
        statusLabel: turkishStatusLabel(data.status),
        iyzicoToken: data.iyzicoToken ?? null,
        iyzicoPaymentId: data.iyzicoPaymentId ?? null,
        iyzicoConversationId: data.iyzicoConversationId ?? null,
        paymentPageUrl: data.paymentPageUrl ?? null,
        paidAt: data.paidAt ?? null,
        source: data.source ?? 'customer_app',
    };
}
