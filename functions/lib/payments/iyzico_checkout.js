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
exports.createIyzicoCheckoutSession = void 0;
exports.createIyzicoCheckoutSessionHandler = createIyzicoCheckoutSessionHandler;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const iyzico_config_1 = require("./iyzico_config");
const iyzico_client_1 = require("./iyzico_client");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const finance_config_1 = require("../pricing/finance_config");
const payment_helpers_1 = require("./payment_helpers");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Iyzipay = require('iyzipay');
function splitName(fullName) {
    const trimmed = (fullName ?? '').trim();
    if (!trimmed) {
        return { name: 'Musteri', surname: 'Cleanza' };
    }
    const parts = trimmed.split(/\s+/);
    if (parts.length === 1) {
        return { name: parts[0], surname: 'Cleanza' };
    }
    return {
        name: parts.slice(0, -1).join(' '),
        surname: parts[parts.length - 1],
    };
}
async function resolveAuthoritativeCheckoutAmount(params) {
    if (params.purpose !== 'offer_accept' || !params.offerId) {
        return {
            chargeAmount: (0, cleanza_pricing_1.roundMoney)(params.clientAmount),
            priceMismatchRejected: false,
        };
    }
    const offerDoc = await (0, payment_helpers_1.db)().collection('offers').doc(params.offerId).get();
    if (!offerDoc.exists) {
        throw new https_1.HttpsError('not-found', 'Teklif bulunamadı.');
    }
    const offer = offerDoc.data() ?? {};
    const providerAmount = (0, cleanza_pricing_1.readProviderAmountFromOffer)(offer);
    if (providerAmount <= 0) {
        throw new https_1.HttpsError('failed-precondition', 'Teklif tutarı geçersiz.');
    }
    const financeConfig = await (0, finance_config_1.readFinanceConfig)();
    const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(providerAmount, financeConfig);
    const clientAmount = (0, cleanza_pricing_1.roundMoney)(params.clientAmount);
    const priceMismatchRejected = Math.abs(clientAmount - pricing.customerTotal) > 0.001;
    if (priceMismatchRejected) {
        console.log('CLIENT_PRICE_MISMATCH_FIXED', {
            offerId: params.offerId,
            clientAmount,
            serverAmount: pricing.customerTotal,
        });
    }
    console.log('CUSTOMER_TOTAL_USED_FOR_PAYMENT', {
        amount: pricing.customerTotal,
        offerId: params.offerId,
    });
    console.log('PROVIDER_AMOUNT_PRESERVED', {
        amount: providerAmount,
        offerId: params.offerId,
    });
    return {
        chargeAmount: pricing.customerTotal,
        providerAmount,
        pricing,
        priceMismatchRejected,
    };
}
async function createIyzicoCheckoutSessionHandler(request) {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    }
    const { jobId, amount, providerId, offerId, purpose } = request.data ?? {};
    if (!jobId || amount == null) {
        throw new https_1.HttpsError('invalid-argument', 'jobId ve amount zorunludur.');
    }
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz ödeme tutarı.');
    }
    const config = (0, iyzico_config_1.readIyzicoConfig)();
    (0, iyzico_config_1.assertIyzicoConfigured)(config);
    const uid = request.auth.uid;
    const jobDoc = await (0, payment_helpers_1.db)().collection('jobs').doc(jobId).get();
    if (!jobDoc.exists) {
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    }
    const job = jobDoc.data() ?? {};
    const customerId = job.customerId ?? job.userId;
    if (customerId !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu iş için ödeme başlatamazsınız.');
    }
    const resolved = await resolveAuthoritativeCheckoutAmount({
        purpose,
        offerId: offerId ?? undefined,
        clientAmount: numericAmount,
    });
    const chargeAmount = resolved.chargeAmount;
    console.log('IYZICO_SANDBOX_CHECKOUT_STARTED', {
        uid,
        jobId,
        amount: chargeAmount,
        clientAmount: (0, cleanza_pricing_1.roundMoney)(numericAmount),
        providerAmount: resolved.providerAmount ?? null,
        providerId: providerId ?? null,
        purpose: purpose ?? null,
        priceMismatchRejected: resolved.priceMismatchRejected,
    });
    const userDoc = await (0, payment_helpers_1.db)().collection('users').doc(uid).get();
    const user = userDoc.data() ?? {};
    const { name, surname } = splitName(user.displayName ??
        user.fullName ??
        request.auth.token.name);
    const paymentRef = (0, payment_helpers_1.db)().collection('payments').doc();
    const paymentId = paymentRef.id;
    const conversationId = paymentId;
    const now = admin.firestore.FieldValue.serverTimestamp();
    const formattedAmount = chargeAmount.toFixed(2);
    const clientIp = (0, payment_helpers_1.resolveClientIp)(request.rawRequest);
    const paymentDraft = {
        userId: uid,
        customerId: uid,
        jobId,
        providerId: providerId ?? null,
        offerId: offerId ?? null,
        purpose: purpose ?? null,
        amount: chargeAmount,
        currency: 'TRY',
        provider: 'iyzico',
        status: 'pending',
        iyzicoConversationId: conversationId,
        source: 'customer_app',
        createdAt: now,
        updatedAt: now,
    };
    if (resolved.providerAmount != null) {
        paymentDraft.providerAmount = resolved.providerAmount;
    }
    if (resolved.pricing) {
        Object.assign(paymentDraft, (0, cleanza_pricing_1.pricingFieldsForFirestore)(resolved.pricing));
    }
    if (resolved.priceMismatchRejected) {
        paymentDraft.priceMismatchRejected = true;
    }
    await paymentRef.set(paymentDraft);
    try {
        const iyzipay = (0, iyzico_client_1.createIyzicoClient)(config);
        const requestBody = {
            locale: Iyzipay.LOCALE.TR,
            conversationId,
            price: formattedAmount,
            paidPrice: formattedAmount,
            currency: Iyzipay.CURRENCY.TRY,
            basketId: jobId,
            paymentGroup: Iyzipay.PAYMENT_GROUP.PRODUCT,
            callbackUrl: config.callbackUrl,
            enabledInstallments: [1, 2, 3, 6, 9],
            buyer: {
                id: uid,
                name,
                surname,
                gsmNumber: user.phoneNumber ?? '+905555555555',
                email: user.email ??
                    request.auth.token.email ??
                    'musteri@cleanza.app',
                identityNumber: '11111111111',
                lastLoginDate: '2023-01-01 12:00:00',
                registrationDate: '2023-01-01 12:00:00',
                registrationAddress: job.publicLocationText ?? 'Turkiye',
                ip: clientIp,
                city: job.city ?? 'Istanbul',
                country: 'Turkey',
                zipCode: '34000',
            },
            shippingAddress: {
                contactName: `${name} ${surname}`.trim(),
                city: job.city ?? 'Istanbul',
                country: 'Turkey',
                address: job.publicLocationText ?? 'Turkiye',
                zipCode: '34000',
            },
            billingAddress: {
                contactName: `${name} ${surname}`.trim(),
                city: job.city ?? 'Istanbul',
                country: 'Turkey',
                address: job.publicLocationText ?? 'Turkiye',
                zipCode: '34000',
            },
            basketItems: [
                {
                    id: jobId,
                    name: 'Cleanza Hizmet Odemesi',
                    category1: 'Hizmet',
                    itemType: Iyzipay.BASKET_ITEM_TYPE.VIRTUAL,
                    price: formattedAmount,
                },
            ],
        };
        const result = await (0, iyzico_client_1.initializeCheckoutForm)(iyzipay, requestBody);
        if (result.status !== 'success' || !result.token) {
            console.log('IYZICO_SANDBOX_CHECKOUT_FAILED', {
                paymentId,
                jobId,
                errorMessage: result.errorMessage ?? 'unknown',
            });
            await paymentRef.update({
                status: 'failed',
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            throw new https_1.HttpsError('internal', 'Ödeme işlemi başlatılamadı. Lütfen daha sonra tekrar deneyin.');
        }
        const paymentPageUrl = result.paymentPageUrl ??
            `https://sandbox-cpp.iyzipay.com?token=${result.token}&lang=tr`;
        await paymentRef.update({
            iyzicoToken: result.token,
            paymentPageUrl,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        console.log('IYZICO_SANDBOX_CHECKOUT_SUCCESS', {
            paymentId,
            jobId,
            hasPaymentPageUrl: Boolean(paymentPageUrl),
            amount: chargeAmount,
        });
        const saved = (await paymentRef.get()).data() ?? paymentDraft;
        return (0, payment_helpers_1.paymentResponsePayload)(paymentId, saved);
    }
    catch (error) {
        console.error('IYZICO_SANDBOX_CHECKOUT_FAILED', {
            paymentId,
            jobId,
            error,
        });
        await paymentRef.set({
            ...paymentDraft,
            status: 'failed',
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
        if (error instanceof https_1.HttpsError) {
            throw error;
        }
        throw new https_1.HttpsError('internal', 'Ödeme işlemi başlatılamadı. Lütfen daha sonra tekrar deneyin.');
    }
}
exports.createIyzicoCheckoutSession = (0, https_1.onCall)(createIyzicoCheckoutSessionHandler);
