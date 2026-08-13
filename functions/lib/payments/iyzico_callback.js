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
exports.iyzicoPaymentCallback = void 0;
exports.verifyIyzicoCallbackHandler = verifyIyzicoCallbackHandler;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const iyzico_config_1 = require("./iyzico_config");
const iyzico_client_1 = require("./iyzico_client");
const payment_helpers_1 = require("./payment_helpers");
const phase12_domain_1 = require("./phase12_domain");
const phase10_closure_1 = require("../marketplace/phase10_closure");
const db = () => admin.firestore();
function tokenFrom(req) {
    return typeof req.body?.token === 'string' ? req.body.token.trim() : '';
}
function page(ok) {
    return `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body><h1>${ok ? 'Ödeme doğrulandı' : 'Ödeme doğrulanamadı'}</h1><p>Cleanza uygulamasına dönebilirsiniz.</p></body></html>`;
}
async function verifyIyzicoCallbackHandler(req, res) {
    if (req.method !== 'POST')
        return res.status(405).send('Method Not Allowed');
    const token = tokenFrom(req);
    if (!token || token.length > 256)
        return res.status(400).send(page(false));
    try {
        const privateQuery = await db().collection('paymentPrivate').where('iyzicoToken', '==', token).limit(2).get();
        if (privateQuery.size !== 1)
            return res.status(400).send(page(false));
        const secretDoc = privateQuery.docs[0];
        const secret = secretDoc.data();
        const paymentId = String(secret.paymentIntentId ?? secretDoc.id);
        const intentRef = db().collection('payments').doc(paymentId);
        const intentSnap = await intentRef.get();
        if (!intentSnap.exists)
            return res.status(400).send(page(false));
        const intent = intentSnap.data() ?? {};
        const config = (0, iyzico_config_1.readIyzicoConfig)();
        (0, iyzico_config_1.assertIyzicoConfigured)(config);
        const paymentEnvironment = (0, iyzico_config_1.assertIyzicoEnvironmentForRecord)(config, intent.isTestData === true, intent.environment);
        if (intent.state === 'paid_held' || intent.state === 'provider_release_approved') {
            await db().collection('paymentAuditEvents').add({ paymentIntentId: paymentId, eventType: 'callback_replay_ignored', environment: paymentEnvironment, createdAt: admin.firestore.FieldValue.serverTimestamp() });
            if (intent.state === 'paid_held') {
                await (0, payment_helpers_1.linkVerifiedPaymentToJob)({ jobId: String(intent.jobId), paymentIntentId: paymentId, paymentState: 'paid_held' });
            }
            return res.status(200).send(page(true));
        }
        const result = await (0, payment_helpers_1.verifyCheckoutToken)({ client: (0, iyzico_client_1.createIyzicoClient)(config), token, conversationId: String(secret.conversationId) });
        const sanitized = (0, phase12_domain_1.validateRetrievedPayment)(intent, secret, result);
        const state = (0, phase12_domain_1.mapVerifiedState)(result);
        const now = admin.firestore.FieldValue.serverTimestamp();
        await intentRef.update({
            state,
            iyzicoPaymentId: sanitized.iyzicoPaymentId,
            paymentTransactionId: sanitized.paymentTransactionId,
            fraudStatus: sanitized.fraudStatus,
            transactionStatus: sanitized.transactionStatus,
            safeCardMetadata: { cardType: sanitized.cardType, cardAssociation: sanitized.cardAssociation, lastFourDigits: sanitized.lastFourDigits },
            verifiedAt: now,
            updatedAt: now,
        });
        await secretDoc.ref.update({ tokenConsumedAt: now, updatedAt: now });
        await db().collection('paymentAuditEvents').add({ paymentIntentId: paymentId, eventType: state === 'paid_held' ? 'payment_verified' : state === 'fraud_review' ? 'fraud_review' : 'payment_failed', environment: paymentEnvironment, createdAt: now });
        if (state === 'paid_held') {
            if (intent.paymentType === 'change_order') {
                await (0, phase10_closure_1.applyChangeOrderPaymentSideEffects)({
                    changeOrderId: String(intent.changeOrderId),
                    jobId: String(intent.jobId),
                });
            }
            else {
                await (0, payment_helpers_1.applyPaidJobSideEffects)({ jobId: String(intent.jobId), providerId: String(intent.providerId), offerId: String(intent.offerId), purpose: 'offer_accept', providerAmount: Number(intent.providerAmountMinor) / 100, amount: Number(intent.grossMinor) / 100 });
                await (0, payment_helpers_1.linkVerifiedPaymentToJob)({ jobId: String(intent.jobId), paymentIntentId: paymentId, paymentState: 'paid_held' });
            }
        }
        return res.status(200).send(page(state === 'paid_held'));
    }
    catch (error) {
        console.error('IYZICO_CALLBACK_REJECTED', { correlationId: req.get?.('x-cloud-trace-context') ?? null, errorType: error instanceof Error ? error.name : 'unknown' });
        return res.status(400).send(page(false));
    }
}
exports.iyzicoPaymentCallback = (0, https_1.onRequest)({ cors: false, invoker: 'public', secrets: [iyzico_config_1.IYZICO_API_KEY, iyzico_config_1.IYZICO_SECRET_KEY] }, verifyIyzicoCallbackHandler);
