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
const legal_acceptance_assert_1 = require("../legal/legal_acceptance_assert");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const finance_config_1 = require("../pricing/finance_config");
const iyzico_config_1 = require("./iyzico_config");
const iyzico_client_1 = require("./iyzico_client");
const phase12_domain_1 = require("./phase12_domain");
const payment_helpers_1 = require("./payment_helpers");
const provider_finance_private_1 = require("./provider_finance_private");
const market_location_management_1 = require("../admin/market_location_management");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Iyzipay = require('iyzipay');
const db = () => admin.firestore();
function required(data, key, message) {
    const value = String(data[key] ?? '').trim();
    if (!value)
        throw new https_1.HttpsError('failed-precondition', message);
    return value;
}
function splitName(fullName) {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length < 2)
        throw new https_1.HttpsError('failed-precondition', 'Ödeme için ad ve soyad bilgisi gereklidir.');
    return { name: parts.slice(0, -1).join(' '), surname: parts[parts.length - 1] };
}
async function createIyzicoCheckoutSessionHandler(request) {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const uid = request.auth.uid;
    const jobId = String(request.data?.jobId ?? '').trim();
    const offerId = String(request.data?.offerId ?? '').trim();
    if (!jobId || !offerId)
        throw new https_1.HttpsError('invalid-argument', 'İş ve teklif bilgisi zorunludur.');
    const [jobSnap, offerSnap, userSnap] = await Promise.all([
        db().collection('jobs').doc(jobId).get(),
        db().collection('offers').doc(offerId).get(),
        db().collection('users').doc(uid).get(),
    ]);
    if (!jobSnap.exists || !offerSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ödeme kapsamı bulunamadı.');
    const job = jobSnap.data() ?? {};
    const offer = offerSnap.data() ?? {};
    const user = userSnap.data() ?? {};
    if (String(job.customerId ?? job.userId ?? '') !== uid)
        throw new https_1.HttpsError('permission-denied', 'Bu ödeme için yetkiniz yok.');
    if (String(offer.jobId ?? '') !== jobId)
        throw new https_1.HttpsError('failed-precondition', 'Teklif iş ilişkisi doğrulanamadı.');
    const providerId = String(offer.providerId ?? '').trim();
    if (!providerId)
        throw new https_1.HttpsError('failed-precondition', 'Usta ilişkisi doğrulanamadı.');
    const selectedOffer = String(job.acceptedOfferId ?? job.selectedOfferId ?? '').trim();
    if (selectedOffer && selectedOffer !== offerId)
        throw new https_1.HttpsError('failed-precondition', 'Seçili teklif doğrulanamadı.');
    const testRunId = String(job.testRunId ?? '').trim();
    if (job.isTestData === true && (!(0, phase12_domain_1.isStrictIsolatedTest)(user, testRunId) ||
        offer.isTestData !== true ||
        String(offer.testRunId ?? '') !== testRunId)) {
        throw new https_1.HttpsError('permission-denied', 'Test ödeme izolasyonu doğrulanamadı.');
    }
    await (0, legal_acceptance_assert_1.assertLegalRequirements)({
        uid,
        actionKey: legal_acceptance_assert_1.LegalProtectedAction.customerPaymentInitiate,
        isTestData: job.isTestData === true,
        testRunId,
        scope: { jobId, offerId },
    });
    const providerFinance = await db().collection('providerFinancePrivate').doc(providerId).get();
    const subMerchantKey = String(providerFinance.data()?.subMerchantKey ?? '').trim();
    if (!providerFinance.exists || !subMerchantKey) {
        throw new https_1.HttpsError('failed-precondition', 'Ustanın iyzico ödeme hesabı hazır değil.');
    }
    (0, provider_finance_private_1.assertPrivateFinanceIsolation)(providerFinance.data() ?? {}, providerId, testRunId);
    if (!(0, provider_finance_private_1.isApprovedFinanceProfile)(providerFinance.data() ?? {})) {
        throw new https_1.HttpsError('failed-precondition', 'Ustanın vergi ve ödeme profili henüz onaylanmadı.');
    }
    const serviceCity = String(job.city ?? '').trim();
    const serviceDistrict = String(job.district ?? '').trim();
    if (serviceCity && serviceDistrict) {
        await (0, market_location_management_1.assertMarketLocationAllowed)({
            city: serviceCity,
            district: serviceDistrict,
            action: 'checkout_init',
            environment: job.isTestData === true ? 'sandbox' : 'live',
            testRunId: job.isTestData === true ? String(job.testRunId ?? '').trim() || undefined : undefined,
        });
    }
    const providerMinor = (0, phase12_domain_1.moneyToMinor)((0, cleanza_pricing_1.readProviderAmountFromOffer)(offer));
    const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(providerMinor / 100, await (0, finance_config_1.readFinanceConfig)());
    const grossMinor = (0, phase12_domain_1.moneyToMinor)(pricing.customerTotal);
    const platformMinor = grossMinor - providerMinor;
    (0, phase12_domain_1.assertMoneyEquation)(grossMinor, platformMinor, providerMinor);
    const paymentId = `iyz_${jobId}_${offerId}`;
    const paymentRef = db().collection('payments').doc(paymentId);
    const privateRef = db().collection('paymentPrivate').doc(paymentId);
    const existing = await paymentRef.get();
    const existingPrivate = await privateRef.get();
    const expiresAt = existingPrivate.data()?.checkoutExpiresAt?.toMillis?.() ?? 0;
    if (existing.exists && ['awaiting_customer_payment', 'verification_pending'].includes(String(existing.data()?.state)) && expiresAt > Date.now()) {
        return {
            paymentIntentId: paymentId,
            paymentPageUrl: existingPrivate.data()?.paymentPageUrl ?? null,
            expiresAt: existingPrivate.data()?.checkoutExpiresAt ?? null,
            state: existing.data()?.state,
            idempotent: true,
        };
    }
    const leaseUntil = admin.firestore.Timestamp.fromMillis(Date.now() + 120000);
    const acquired = await db().runTransaction(async (transaction) => {
        const current = await transaction.get(paymentRef);
        const data = current.data() ?? {};
        const activeLease = data.state === 'initialization_pending' &&
            Number(data.initializationLeaseUntil?.toMillis?.() ?? 0) > Date.now();
        if (activeLease)
            return false;
        transaction.set(paymentRef, {
            paymentIntentId: paymentId,
            customerId: uid,
            providerId,
            jobId,
            offerId,
            state: 'initialization_pending',
            initializationLeaseUntil: leaseUntil,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
        return true;
    });
    if (!acquired) {
        return { paymentIntentId: paymentId, paymentPageUrl: null, state: 'initialization_pending', idempotent: true };
    }
    const fullName = required(user, 'fullName', 'Ödeme için ad soyad bilgisi gereklidir.');
    const { name, surname } = splitName(fullName);
    const identityNumber = required(user, 'identityNumber', 'Ödeme için doğrulanmış kimlik bilgisi gereklidir.');
    const phone = required(user, 'phoneNumber', 'Ödeme için doğrulanmış telefon gereklidir.');
    const email = required(user, 'email', 'Ödeme için doğrulanmış e-posta gereklidir.');
    const address = required(user, 'verifiedAddress', 'Ödeme için doğrulanmış fatura adresi gereklidir.');
    const city = required(user, 'city', 'Ödeme için şehir bilgisi gereklidir.');
    const config = (0, iyzico_config_1.readIyzicoConfig)();
    (0, iyzico_config_1.assertIyzicoConfigured)(config);
    const now = admin.firestore.FieldValue.serverTimestamp();
    const conversationId = `conv_${paymentId}`;
    const basketId = `basket_${paymentId}`;
    await paymentRef.set({
        paymentIntentId: paymentId,
        customerId: uid,
        providerId,
        jobId,
        offerId,
        grossMinor,
        platformCommissionMinor: platformMinor,
        providerAmountMinor: providerMinor,
        currency: 'TRY',
        provider: 'iyzico',
        environment: 'sandbox',
        state: 'initialization_pending',
        testRunId: testRunId || null,
        isTestData: job.isTestData === true,
        createdAt: existing.exists ? existing.data()?.createdAt ?? now : now,
        updatedAt: now,
    }, { merge: true });
    const result = await (0, iyzico_client_1.initializeCheckoutForm)((0, iyzico_client_1.createIyzicoClient)(config), {
        locale: Iyzipay.LOCALE.TR,
        conversationId,
        price: (0, phase12_domain_1.minorToMoney)(grossMinor),
        paidPrice: (0, phase12_domain_1.minorToMoney)(grossMinor),
        currency: Iyzipay.CURRENCY.TRY,
        basketId,
        paymentGroup: Iyzipay.PAYMENT_GROUP.PRODUCT,
        callbackUrl: config.callbackUrl,
        enabledInstallments: [1, 2, 3, 6, 9],
        buyer: { id: uid, name, surname, gsmNumber: phone, email, identityNumber, registrationAddress: address, ip: (0, payment_helpers_1.resolveClientIp)(request.rawRequest), city, country: 'Turkey' },
        billingAddress: { contactName: fullName, city, country: 'Turkey', address },
        basketItems: [{ id: paymentId, name: String(job.title ?? 'Cleanza Hizmeti'), category1: 'Hizmet', itemType: Iyzipay.BASKET_ITEM_TYPE.VIRTUAL, price: (0, phase12_domain_1.minorToMoney)(grossMinor), subMerchantKey, subMerchantPrice: (0, phase12_domain_1.minorToMoney)(providerMinor) }],
    });
    if (result.status !== 'success' || !result.token || !result.paymentPageUrl) {
        await paymentRef.update({ state: 'failed', updatedAt: now });
        throw new https_1.HttpsError('failed-precondition', 'Ödeme sayfası başlatılamadı. Lütfen tekrar deneyin.');
    }
    const checkoutExpiresAt = admin.firestore.Timestamp.fromMillis(Date.now() + Number(result.tokenExpireTime ?? 1800) * 1000);
    await privateRef.set({ paymentIntentId: paymentId, iyzicoToken: result.token, paymentPageUrl: result.paymentPageUrl, checkoutExpiresAt, conversationId, basketId, createdAt: now, updatedAt: now });
    await paymentRef.update({ state: 'awaiting_customer_payment', checkoutExpiresAt, updatedAt: now });
    await db().collection('paymentAuditEvents').add({ paymentIntentId: paymentId, eventType: 'payment_initialized', correlationId: conversationId, environment: 'sandbox', isTestData: job.isTestData === true, testRunId: testRunId || null, createdAt: now });
    return { paymentIntentId: paymentId, paymentPageUrl: result.paymentPageUrl, expiresAt: checkoutExpiresAt, state: 'awaiting_customer_payment', idempotent: false };
}
exports.createIyzicoCheckoutSession = (0, https_1.onCall)({ secrets: [iyzico_config_1.IYZICO_API_KEY, iyzico_config_1.IYZICO_SECRET_KEY], enforceAppCheck: true }, createIyzicoCheckoutSessionHandler);
