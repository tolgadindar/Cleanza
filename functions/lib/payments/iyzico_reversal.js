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
exports.reverseIyzicoPayment = void 0;
exports.reverseIyzicoPaymentHandler = reverseIyzicoPaymentHandler;
exports.systemRefundIyzicoPayment = systemRefundIyzicoPayment;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const iyzico_client_1 = require("./iyzico_client");
const iyzico_config_1 = require("./iyzico_config");
const phase12_domain_1 = require("./phase12_domain");
const job_cancelled_statuses_1 = require("../marketplace/job_cancelled_statuses");
const provider_finance_private_1 = require("./provider_finance_private");
const db = () => admin.firestore();
/**
 * Shared iyzico cancel/refund execution. Callers decide WHO may reverse
 * (customer callable below, or the system path for product orders); this
 * only re-validates the finance record and talks to iyzico.
 */
async function executeIyzicoReversal(params) {
    const { id, ref, payment, operation } = params;
    const providerId = String(payment.providerId ?? '');
    const finance = await db().collection('providerFinancePrivate').doc(providerId).get();
    if (!finance.exists)
        throw new https_1.HttpsError('failed-precondition', 'Ödeme hesabı bilgileri eksik.');
    if (payment.isTestData === true) {
        (0, provider_finance_private_1.assertPrivateFinanceIsolation)(finance.data() ?? {}, providerId, String(payment.testRunId ?? ''));
    }
    else {
        (0, provider_finance_private_1.assertLiveFinanceOwnership)(finance.data() ?? {}, providerId);
    }
    const config = (0, iyzico_config_1.readIyzicoConfig)();
    (0, iyzico_config_1.assertIyzicoConfigured)(config);
    const paymentEnvironment = (0, iyzico_config_1.assertIyzicoEnvironmentForRecord)(config, payment.isTestData === true, payment.environment);
    const client = (0, iyzico_client_1.createIyzicoClient)(config);
    const conversationId = `reverse_${id}_${operation}`;
    const body = operation === 'cancel'
        ? { locale: 'tr', conversationId, paymentId: payment.iyzicoPaymentId }
        : { locale: 'tr', conversationId, paymentTransactionId: payment.paymentTransactionId, price: (0, phase12_domain_1.minorToMoney)(Number(payment.grossMinor)), currency: 'TRY' };
    const api = operation === 'cancel' ? client.cancel : client.refund;
    const now = admin.firestore.FieldValue.serverTimestamp();
    if (operation === 'refund')
        await ref.update({ state: 'refund_pending', updatedAt: now });
    try {
        const result = await (0, iyzico_client_1.callIyzico)(api.create.bind(api), body);
        if (result.status !== 'success')
            throw new Error('reversal_failed');
        const state = operation === 'cancel' ? 'cancelled' : 'refunded';
        await ref.update({ state, reversedAt: now, reversalReason: params.reason ?? null, updatedAt: now });
        await db().collection('paymentAuditEvents').add({ paymentIntentId: id, eventType: state, reason: params.reason ?? null, environment: paymentEnvironment, createdAt: now });
        return { ok: true, state, idempotent: false };
    }
    catch (_) {
        if (operation === 'refund')
            await ref.update({ state: 'paid_held', updatedAt: admin.firestore.FieldValue.serverTimestamp() });
        throw new https_1.HttpsError('unavailable', 'İptal veya iade işlemi tamamlanamadı. Lütfen tekrar deneyin.');
    }
}
async function reverseIyzicoPaymentHandler(request) {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const id = String(request.data?.paymentIntentId ?? '').trim();
    const operation = String(request.data?.operation ?? '').trim();
    if (!id || !['cancel', 'refund'].includes(operation))
        throw new https_1.HttpsError('invalid-argument', 'Geçerli ödeme ve işlem zorunludur.');
    const ref = db().collection('payments').doc(id);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Ödeme kaydı bulunamadı.');
    const payment = snap.data() ?? {};
    if (payment.state === 'cancelled' || payment.state === 'refunded')
        return { ok: true, state: payment.state, idempotent: true };
    (0, phase12_domain_1.assertReversalAllowed)(payment.state, payment.customerId === request.auth.uid);
    // Ürün + montaj siparişi: iade yalnız sipariş akışı üzerinden (montaj
    // öncesi iptal / usta reddi / 24 saat). Doğrudan çağrı montajdan sonra da
    // iade almaya izin verirdi.
    const jobId = String(payment.jobId ?? '').trim();
    if (jobId) {
        const job = (await db().collection('jobs').doc(jobId).get()).data() ?? {};
        if (String(job.jobKind ?? '') === 'product_install') {
            throw new https_1.HttpsError('failed-precondition', 'Ürün siparişi iadesi sipariş iptali üzerinden yapılır.');
        }
        // Hizmet işi: iş sürerken veya bittikten sonra müşteri parayı kendi başına
        // geri çekemez; iptal talebini ekip inceler. Yalnız iptal edilmiş işte iade.
        if (!(0, job_cancelled_statuses_1.isCancelledJobStatus)(job.status)) {
            throw new https_1.HttpsError('failed-precondition', 'Ödemesi alınmış iş için iptal talebi oluşturun; ekibimiz inceleyip iadeyi yapar.');
        }
    }
    return executeIyzicoReversal({ id, ref, payment, operation: operation });
}
/**
 * System-initiated full refund (no customer actor) — product orders cancelled
 * before installation, rejected/expired by the seller, or a late payment that
 * arrived for an already-cancelled order. Tries same-day `cancel` first, then
 * `refund`. Idempotent on already-reversed payments; only `paid_held` money is
 * ever reversed here (never released or in-flight payments).
 */
async function systemRefundIyzicoPayment(paymentIntentId, reason) {
    const id = String(paymentIntentId ?? '').trim();
    if (!id)
        return { ok: false, state: 'missing', idempotent: false };
    const ref = db().collection('payments').doc(id);
    const snap = await ref.get();
    if (!snap.exists)
        return { ok: false, state: 'missing', idempotent: false };
    const payment = snap.data() ?? {};
    const state = String(payment.state ?? '');
    if (state === 'cancelled' || state === 'refunded')
        return { ok: true, state, idempotent: true };
    if (state !== 'paid_held') {
        throw new https_1.HttpsError('failed-precondition', `Ödeme bu durumda iade edilemez: ${state}`);
    }
    try {
        return await executeIyzicoReversal({ id, ref, payment, operation: 'cancel', reason });
    }
    catch (_) {
        const fresh = (await ref.get()).data() ?? {};
        // A parallel call may have reversed it meanwhile; a second refund would fail
        // at iyzico and put the record back to paid_held.
        if (fresh.state === 'cancelled' || fresh.state === 'refunded') {
            return { ok: true, state: String(fresh.state), idempotent: true };
        }
        return executeIyzicoReversal({ id, ref, payment: fresh, operation: 'refund', reason });
    }
}
exports.reverseIyzicoPayment = (0, https_1.onCall)({ secrets: [iyzico_config_1.IYZICO_API_KEY, iyzico_config_1.IYZICO_SECRET_KEY], enforceAppCheck: true }, reverseIyzicoPaymentHandler);
