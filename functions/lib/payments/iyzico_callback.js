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
function extractCallbackToken(req) {
    const bodyToken = req.body?.token;
    if (typeof bodyToken === 'string' && bodyToken.trim()) {
        return bodyToken.trim();
    }
    const queryToken = req.query?.token;
    if (typeof queryToken === 'string' && queryToken.trim()) {
        return queryToken.trim();
    }
    return null;
}
function buildRedirectHtml(success, paymentId) {
    const title = success ? 'Odeme basarili' : 'Odeme basarisiz';
    const message = success
        ? 'Odemeniz alindi. Uygulamaya donebilirsiniz.'
        : 'Odeme tamamlanamadi. Uygulamaya donup tekrar deneyebilirsiniz.';
    return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <style>
    body { font-family: sans-serif; background: #1f2a1f; color: #f5f0df; padding: 24px; }
    .card { max-width: 420px; margin: 40px auto; background: #2c382c; border-radius: 16px; padding: 24px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${title}</h1>
    <p>${message}</p>
    <p style="opacity:.7;font-size:12px;">Ref: ${paymentId}</p>
  </div>
</body>
</html>`;
}
async function verifyIyzicoCallbackHandler(req, res) {
    console.log('IYZICO_CALLBACK_RECEIVED', {
        method: req.method,
        hasBodyToken: Boolean(req.body?.token),
        hasQueryToken: Boolean(req.query?.token),
    });
    if (req.method !== 'POST' && req.method !== 'GET') {
        res.status(405).send('Method Not Allowed');
        return;
    }
    const token = extractCallbackToken(req);
    if (!token) {
        console.log('IYZICO_CALLBACK_FAILED reason=missing_token');
        res.status(400).send('token zorunludur');
        return;
    }
    try {
        const config = (0, iyzico_config_1.readIyzicoConfig)();
        (0, iyzico_config_1.assertIyzicoConfigured)(config);
        const paymentDoc = await (0, payment_helpers_1.findPaymentByIyzicoToken)(token);
        if (!paymentDoc) {
            console.log('IYZICO_CALLBACK_FAILED reason=payment_not_found', { token });
            res.status(404).send('Odeme kaydi bulunamadi');
            return;
        }
        const paymentId = paymentDoc.id;
        const payment = paymentDoc.data();
        if (payment.status === 'paid') {
            res.status(200).send(buildRedirectHtml(true, paymentId));
            return;
        }
        const conversationId = payment.iyzicoConversationId ?? paymentId;
        const client = (0, iyzico_client_1.createIyzicoClient)(config);
        const result = await (0, payment_helpers_1.verifyCheckoutToken)({
            client,
            token,
            conversationId,
        });
        const paid = result.status === 'success' && result.paymentStatus === 'SUCCESS';
        const failed = result.status !== 'success' ||
            result.paymentStatus === 'FAILURE' ||
            result.paymentStatus === 'INIT_THREEDS';
        if (paid) {
            console.log('IYZICO_CALLBACK_VERIFIED', { paymentId, jobId: payment.jobId });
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
            console.log('PAYMENT_MARKED_PAID', {
                paymentId,
                jobId: payment.jobId,
                iyzicoPaymentId: result.paymentId ?? null,
            });
            res.status(200).send(buildRedirectHtml(true, paymentId));
            return;
        }
        if (failed) {
            await paymentDoc.ref.update({
                status: 'failed',
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            console.log('PAYMENT_MARKED_FAILED', {
                paymentId,
                jobId: payment.jobId,
                paymentStatus: result.paymentStatus ?? null,
                errorMessage: result.errorMessage ?? null,
            });
            res.status(200).send(buildRedirectHtml(false, paymentId));
            return;
        }
        console.log('IYZICO_CALLBACK_FAILED reason=unverified_status', {
            paymentId,
            paymentStatus: result.paymentStatus ?? null,
        });
        res.status(200).send(buildRedirectHtml(false, paymentId));
    }
    catch (error) {
        console.error('IYZICO_CALLBACK_FAILED', { error });
        res.status(500).send('Odeme dogrulanamadi');
    }
}
exports.iyzicoPaymentCallback = (0, https_1.onRequest)({ cors: false, invoker: 'public' }, verifyIyzicoCallbackHandler);
