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
function view(id, payment) {
    return {
        paymentId: id,
        paymentIntentId: id,
        jobId: payment.jobId,
        state: payment.state ?? 'awaiting_customer_payment',
        status: payment.state ?? 'awaiting_customer_payment',
        currency: payment.currency ?? 'TRY',
        grossMinor: payment.grossMinor,
        environment: payment.environment ?? 'sandbox',
        checkoutExpiresAt: payment.checkoutExpiresAt ?? null,
        paidAt: payment.verifiedAt ?? null,
    };
}
async function retrieveIyzicoPaymentStatusHandler(request) {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const id = String(request.data?.paymentIntentId ?? request.data?.paymentId ?? '').trim();
    if (!id)
        throw new https_1.HttpsError('invalid-argument', 'Ödeme kaydı zorunludur.');
    const snap = await admin.firestore().collection('payments').doc(id).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Ödeme kaydı bulunamadı.');
    const payment = snap.data() ?? {};
    if (![payment.customerId, payment.providerId].includes(request.auth.uid)) {
        throw new https_1.HttpsError('permission-denied', 'Bu ödeme kaydına erişemezsiniz.');
    }
    return view(id, payment);
}
exports.retrieveIyzicoPaymentStatus = (0, https_1.onCall)({ enforceAppCheck: true }, retrieveIyzicoPaymentStatusHandler);
