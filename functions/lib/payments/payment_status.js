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
exports.retrieveIyzicoPaymentStatus = void 0;
exports.retrieveIyzicoPaymentStatusHandler = retrieveIyzicoPaymentStatusHandler;
exports.getPaymentStatusHandler = retrieveIyzicoPaymentStatusHandler;
const https_1 = require("firebase-functions/v2/https");
const admin = __importStar(require("firebase-admin"));
const iyzico_config_1 = require("./iyzico_config");
const iyzico_client_1 = require("./iyzico_client");
const payment_helpers_1 = require("./payment_helpers");
async function retrieveIyzicoPaymentStatusHandler(request) {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    }
    const paymentId = request.data?.paymentId?.trim();
    if (!paymentId) {
        throw new https_1.HttpsError('invalid-argument', 'paymentId zorunludur.');
    }
    const paymentDoc = await (0, payment_helpers_1.db)().collection('payments').doc(paymentId).get();
    if (!paymentDoc.exists) {
        throw new https_1.HttpsError('not-found', 'Ödeme kaydı bulunamadı.');
    }
    const payment = paymentDoc.data() ?? {};
    const ownerId = payment.customerId ??
        payment.userId;
    if (ownerId !== request.auth.uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu ödeme kaydına erişemezsiniz.');
    }
    let status = payment.status ?? 'pending';
    if (status === 'pending' && payment.iyzicoToken) {
        try {
            const config = (0, iyzico_config_1.readIyzicoConfig)();
            (0, iyzico_config_1.assertIyzicoConfigured)(config);
            const client = (0, iyzico_client_1.createIyzicoClient)(config);
            const conversationId = payment.iyzicoConversationId ?? paymentId;
            const result = await (0, payment_helpers_1.verifyCheckoutToken)({
                client,
                token: payment.iyzicoToken,
                conversationId,
            });
            if (result.status === 'success' && result.paymentStatus === 'SUCCESS') {
                status = 'paid';
                await paymentDoc.ref.update({
                    status: 'paid',
                    iyzicoPaymentId: result.paymentId ?? null,
                    paidAt: admin.firestore.FieldValue.serverTimestamp(),
                    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                });
                await (0, payment_helpers_1.applyPaidJobSideEffects)({
                    jobId: payment.jobId,
                    providerId: payment.providerId ?? undefined,
                    offerId: payment.offerId ?? undefined,
                    purpose: payment.purpose ?? undefined,
                    amount: Number(payment.amount ?? 0),
                    providerAmount: payment.providerAmount != null
                        ? Number(payment.providerAmount)
                        : undefined,
                });
                console.log('PAYMENT_MARKED_PAID', { paymentId, source: 'status_poll' });
            }
            else if (result.paymentStatus === 'FAILURE' ||
                result.status !== 'success') {
                status = 'failed';
                await paymentDoc.ref.update({
                    status: 'failed',
                    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                });
                console.log('PAYMENT_MARKED_FAILED', { paymentId, source: 'status_poll' });
            }
        }
        catch (error) {
            console.log('PAYMENT_STATUS_READ_FAILED', { paymentId, error });
        }
    }
    const latest = (await paymentDoc.ref.get()).data() ?? payment;
    return (0, payment_helpers_1.paymentResponsePayload)(paymentId, { ...latest, status });
}
exports.retrieveIyzicoPaymentStatus = (0, https_1.onCall)(retrieveIyzicoPaymentStatusHandler);
