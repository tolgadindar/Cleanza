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
exports.createChangeOrderCheckoutSession = void 0;
exports.createChangeOrderCheckoutSessionHandler = createChangeOrderCheckoutSessionHandler;
/**
 * Real iyzico checkout for a Change Order price delta (additional/changed
 * scope proposed mid-job). Mirrors iyzico_checkout.ts's session-creation
 * pattern (same provider sub-merchant split, same buyer verification) but
 * keyed off a contractChangeOrders doc instead of an accepted offer, and
 * charges only the price delta — not the full job price.
 *
 * activateContractChangeOrderMockPayment (phase10_closure.ts) remains the
 * mock-payment path for isTestData jobs; this handler is the real-money
 * path for everything else. iyzico_callback.ts branches on
 * payment.paymentType to activate the change order instead of applying
 * normal job-paid side effects.
 */
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const legal_acceptance_assert_1 = require("../legal/legal_acceptance_assert");
const legal_release_1 = require("../legal/legal_release");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const finance_config_1 = require("../pricing/finance_config");
const iyzico_config_1 = require("./iyzico_config");
const iyzico_client_1 = require("./iyzico_client");
const phase12_domain_1 = require("./phase12_domain");
const payment_helpers_1 = require("./payment_helpers");
const provider_finance_private_1 = require("./provider_finance_private");
const customer_identity_private_1 = require("./customer_identity_private");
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
async function createChangeOrderCheckoutSessionHandler(request) {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const uid = request.auth.uid;
    const changeOrderId = String(request.data?.changeOrderId ?? '').trim();
    if (!changeOrderId)
        throw new https_1.HttpsError('invalid-argument', 'changeOrderId gerekli.');
    const coRef = db().collection('contractChangeOrders').doc(changeOrderId);
    const coSnap = await coRef.get();
    if (!coSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ek iş kaydı bulunamadı.');
    const co = coSnap.data() ?? {};
    const status = String(co.status ?? '');
    if (status === 'activated') {
        return { changeOrderId, paymentPageUrl: null, state: 'activated', idempotent: true };
    }
    if (status === 'rejected' || status === 'cancelled') {
        throw new https_1.HttpsError('failed-precondition', 'İptal/reddedilmiş ek iş için ödeme başlatılamaz.');
    }
    if (status !== 'accepted' && status !== 'awaiting_mock_payment') {
        throw new https_1.HttpsError('failed-precondition', 'Ek iş henüz kabul edilmedi.');
    }
    const jobId = String(co.jobId ?? co.parentJobId ?? '').trim();
    if (!jobId)
        throw new https_1.HttpsError('failed-precondition', 'Ek iş bir işe bağlı değil.');
    const [jobSnap, userSnap] = await Promise.all([
        db().collection('jobs').doc(jobId).get(),
        db().collection('users').doc(uid).get(),
    ]);
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    const job = jobSnap.data() ?? {};
    const user = userSnap.data() ?? {};
    if (job.organizationId) {
        throw new https_1.HttpsError('failed-precondition', 'Kurumsal işler için ek iş ödemesi henüz desteklenmiyor.');
    }
    if (String(job.customerId ?? job.userId ?? '') !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu ödeme için yetkiniz yok.');
    }
    const providerId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
    if (!providerId)
        throw new https_1.HttpsError('failed-precondition', 'Usta ilişkisi doğrulanamadı.');
    const oldPrice = Number(co.oldPriceSnapshot?.amount ?? co.oldPriceSnapshot ?? 0);
    const newPrice = Number(co.newPriceSnapshot?.amount ?? co.newPriceSnapshot ?? 0);
    const deltaProviderAmount = newPrice - oldPrice;
    if (!Number.isFinite(deltaProviderAmount) || deltaProviderAmount <= 0) {
        throw new https_1.HttpsError('failed-precondition', 'Bu ek işin ödeme gerektiren bir fiyat farkı yok.');
    }
    const testRunId = String(job.testRunId ?? '').trim();
    if (job.isTestData === true && !(0, phase12_domain_1.isStrictIsolatedTest)(user, testRunId)) {
        throw new https_1.HttpsError('permission-denied', 'Test ödeme izolasyonu doğrulanamadı.');
    }
    await (0, legal_acceptance_assert_1.assertLegalRequirements)({
        uid,
        actionKey: legal_acceptance_assert_1.LegalProtectedAction.customerPaymentInitiate,
        isTestData: job.isTestData === true,
        testRunId,
        scope: { jobId, changeOrderId },
    });
    (0, legal_release_1.assertLegalReleaseProductionReady)(job.isTestData === true);
    const providerFinance = await db().collection('providerFinancePrivate').doc(providerId).get();
    const subMerchantKey = String(providerFinance.data()?.subMerchantKey ?? '').trim();
    if (!providerFinance.exists || !subMerchantKey) {
        throw new https_1.HttpsError('failed-precondition', 'Ustanın iyzico ödeme hesabı hazır değil.');
    }
    if (job.isTestData === true) {
        (0, provider_finance_private_1.assertPrivateFinanceIsolation)(providerFinance.data() ?? {}, providerId, testRunId);
    }
    else {
        (0, provider_finance_private_1.assertLiveFinanceOwnership)(providerFinance.data() ?? {}, providerId);
    }
    if (!(0, provider_finance_private_1.isApprovedFinanceProfile)(providerFinance.data() ?? {})) {
        throw new https_1.HttpsError('failed-precondition', 'Ustanın vergi ve ödeme profili henüz onaylanmadı.');
    }
    const config = (0, iyzico_config_1.readIyzicoConfig)();
    (0, iyzico_config_1.assertIyzicoConfigured)(config);
    const paymentEnvironment = (0, iyzico_config_1.assertIyzicoEnvironmentForRecord)(config, job.isTestData === true);
    const providerMinor = (0, phase12_domain_1.moneyToMinor)(deltaProviderAmount);
    const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(providerMinor / 100, await (0, finance_config_1.readFinanceConfig)());
    const grossMinor = (0, phase12_domain_1.moneyToMinor)(pricing.customerTotal);
    const platformMinor = grossMinor - providerMinor;
    (0, phase12_domain_1.assertMoneyEquation)(grossMinor, platformMinor, providerMinor);
    const paymentId = `iyzco_${changeOrderId}`;
    const paymentRef = db().collection('payments').doc(paymentId);
    const privateRef = db().collection('paymentPrivate').doc(paymentId);
    const existing = await paymentRef.get();
    const existingPrivate = await privateRef.get();
    const expiresAt = existingPrivate.data()?.checkoutExpiresAt?.toMillis?.() ?? 0;
    if (existing.exists &&
        ['awaiting_customer_payment', 'verification_pending'].includes(String(existing.data()?.state)) &&
        expiresAt > Date.now()) {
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
            paymentType: 'change_order',
            changeOrderId,
            customerId: uid,
            providerId,
            jobId,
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
    const identityNumber = required({ identityNumber: await (0, customer_identity_private_1.readCustomerIdentityNumber)(uid, user) }, 'identityNumber', 'Ödeme için doğrulanmış kimlik bilgisi gereklidir.');
    const phone = required(user, 'phoneNumber', 'Ödeme için doğrulanmış telefon gereklidir.');
    const email = required(user, 'email', 'Ödeme için doğrulanmış e-posta gereklidir.');
    const address = required(user, 'verifiedAddress', 'Ödeme için doğrulanmış fatura adresi gereklidir.');
    const city = required(user, 'city', 'Ödeme için şehir bilgisi gereklidir.');
    const now = admin.firestore.FieldValue.serverTimestamp();
    const conversationId = `conv_${paymentId}`;
    const basketId = `basket_${paymentId}`;
    await paymentRef.set({
        grossMinor,
        platformCommissionMinor: platformMinor,
        platformFeeNetMinor: (0, phase12_domain_1.moneyToMinor)(pricing.platformFeeNet),
        platformFeeVatMinor: (0, phase12_domain_1.moneyToMinor)(pricing.platformFeeVat),
        providerAmountMinor: providerMinor,
        currency: 'TRY',
        provider: 'iyzico',
        environment: paymentEnvironment,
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
        buyer: {
            id: uid,
            name,
            surname,
            gsmNumber: phone,
            email,
            identityNumber,
            registrationAddress: address,
            ip: (0, payment_helpers_1.resolveClientIp)(request.rawRequest),
            city,
            country: 'Turkey',
        },
        billingAddress: { contactName: fullName, city, country: 'Turkey', address },
        basketItems: [
            {
                id: paymentId,
                name: String(co.changeReason ?? 'Ek İş'),
                category1: 'Ek İş',
                itemType: Iyzipay.BASKET_ITEM_TYPE.VIRTUAL,
                price: (0, phase12_domain_1.minorToMoney)(grossMinor),
                subMerchantKey,
                subMerchantPrice: (0, phase12_domain_1.minorToMoney)(providerMinor),
            },
        ],
    });
    if (result.status !== 'success' || !result.token || !result.paymentPageUrl) {
        await paymentRef.update({ state: 'failed', updatedAt: now });
        throw new https_1.HttpsError('failed-precondition', 'Ödeme sayfası başlatılamadı. Lütfen tekrar deneyin.');
    }
    const checkoutExpiresAt = admin.firestore.Timestamp.fromMillis(Date.now() + Number(result.tokenExpireTime ?? 1800) * 1000);
    await privateRef.set({
        paymentIntentId: paymentId,
        iyzicoToken: result.token,
        paymentPageUrl: result.paymentPageUrl,
        checkoutExpiresAt,
        conversationId,
        basketId,
        createdAt: now,
        updatedAt: now,
    });
    await paymentRef.update({ state: 'awaiting_customer_payment', checkoutExpiresAt, updatedAt: now });
    await coRef.set({ status: 'awaiting_payment', updatedAt: now }, { merge: true });
    await db()
        .collection('paymentAuditEvents')
        .add({
        paymentIntentId: paymentId,
        eventType: 'payment_initialized',
        correlationId: conversationId,
        environment: paymentEnvironment,
        isTestData: job.isTestData === true,
        testRunId: testRunId || null,
        createdAt: now,
    });
    return {
        paymentIntentId: paymentId,
        paymentPageUrl: result.paymentPageUrl,
        expiresAt: checkoutExpiresAt,
        state: 'awaiting_customer_payment',
        idempotent: false,
    };
}
exports.createChangeOrderCheckoutSession = (0, https_1.onCall)({ secrets: [iyzico_config_1.IYZICO_API_KEY, iyzico_config_1.IYZICO_SECRET_KEY], enforceAppCheck: true }, createChangeOrderCheckoutSessionHandler);
