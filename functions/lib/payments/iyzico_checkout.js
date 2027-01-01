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
exports.createIyzicoCheckoutSession = exports.SETTLED_PAYMENT_STATES = void 0;
exports.createIyzicoCheckoutSessionHandler = createIyzicoCheckoutSessionHandler;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const callable_regions_1 = require("../config/callable_regions");
const legal_acceptance_assert_1 = require("../legal/legal_acceptance_assert");
const legal_release_1 = require("../legal/legal_release");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const finance_config_1 = require("../pricing/finance_config");
const iyzico_config_1 = require("./iyzico_config");
const iyzico_client_1 = require("./iyzico_client");
const phase12_domain_1 = require("./phase12_domain");
const payment_helpers_1 = require("./payment_helpers");
const provider_finance_private_1 = require("./provider_finance_private");
const market_location_management_1 = require("../admin/market_location_management");
const usta_opening_1 = require("../marketplace/usta_opening");
const fixed_price_orders_1 = require("../marketplace/fixed_price_orders");
const organization_membership_1 = require("../marketplace/organization_membership");
const corporate_recurring_system_1 = require("../marketplace/corporate_recurring_system");
const iyzico_submerchant_1 = require("./iyzico_submerchant");
const customer_identity_private_1 = require("./customer_identity_private");
const notification_triggers_helpers_1 = require("../notifications/notification_triggers_helpers");
const product_order_core_1 = require("../marketplace/product_order_core");
const product_install_slots_1 = require("../marketplace/product_install_slots");
const job_cancelled_statuses_1 = require("../marketplace/job_cancelled_statuses");
const notification_secrets_1 = require("../notifications/notification_secrets");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Iyzipay = require('iyzipay');
const db = () => admin.firestore();
/** States in which the customer's money is held or already passed on. */
exports.SETTLED_PAYMENT_STATES = new Set([
    'paid_held',
    'fraud_review',
    'release_pending',
    'release_failed',
    'provider_release_approved',
    'refund_pending',
]);
/**
 * P1: corporate jobs are approved against job.estimatedAmount, but the real
 * spend is only known once an offer is actually paid — re-validate the FINAL
 * amount against budget policy here, before initiating checkout (payment
 * can't safely be "un-captured" after the fact). Mirrors the same guard in
 * corporate_payment.ts's markCorporateMockPayment.
 */
async function assertCorporateCheckoutBudgetOk(params) {
    const { jobId, job, finalAmount } = params;
    const budgetPolicy = (job.budgetPolicy || {});
    const perRequestLimit = typeof budgetPolicy.perRequestLimit === 'number' ? budgetPolicy.perRequestLimit : null;
    const reservationId = `bres_${jobId}`;
    const jobRef = db().collection('jobs').doc(jobId);
    if (perRequestLimit != null && finalAmount > perRequestLimit) {
        await jobRef.update({
            budgetBlocked: true,
            budgetBlockReason: 'per_request_limit_checkout',
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        throw new https_1.HttpsError('failed-precondition', 'Bütçe aşımı: kabul edilen teklif tutarı limiti aşıyor', { code: 'PER_REQUEST_BUDGET_EXCEEDED' });
    }
    try {
        await (0, corporate_recurring_system_1.assertCumulativeBudget)({
            organizationId: String(job.organizationId ?? ''),
            serviceLocationId: String(job.serviceLocationId ?? ''),
            categoryId: String(job.category ?? job.serviceId ?? ''),
            amount: finalAmount,
            budgetPolicy,
            excludeReservationId: reservationId,
        });
    }
    catch (error) {
        await jobRef.update({
            budgetBlocked: true,
            budgetBlockReason: error instanceof https_1.HttpsError
                ? String(error.details?.code ?? 'cumulative_limit_checkout')
                : 'cumulative_limit_checkout',
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        throw error;
    }
}
// Customer-facing checkout errors carry `details.code` so the client can
// route straight to the KYC screen instead of showing a generic "service
// unavailable" message — see payment_repository.dart's error mapping, which
// otherwise collapses every failed-precondition into one message.
function required(data, key, message) {
    const value = String(data[key] ?? '').trim();
    if (!value) {
        throw new https_1.HttpsError('failed-precondition', message, {
            code: 'CUSTOMER_KYC_REQUIRED',
            field: key,
        });
    }
    return value;
}
function splitName(fullName) {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length < 2) {
        throw new https_1.HttpsError('failed-precondition', 'Ödeme için ad ve soyad bilgisi gereklidir.', {
            code: 'CUSTOMER_KYC_REQUIRED',
            field: 'fullName',
        });
    }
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
    const [jobSnap, userSnap] = await Promise.all([
        db().collection('jobs').doc(jobId).get(),
        db().collection('users').doc(uid).get(),
    ]);
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ödeme kapsamı bulunamadı.');
    const job = jobSnap.data() ?? {};
    const user = userSnap.data() ?? {};
    if ((0, job_cancelled_statuses_1.isCancelledJobStatus)(job.status)) {
        throw new https_1.HttpsError('failed-precondition', 'Bu talep iptal edildiği için ödeme alınamaz.');
    }
    // Ürün + montaj siparişi: teklif kaydı yok (acceptedOfferId = product_<jobId>);
    // usta tutarı ve adet sunucuya özel productOrderPrivate/{jobId}'den okunur.
    const productOrder = (0, product_order_core_1.isProductInstallJob)(job);
    let offer;
    let productItemCount;
    if (productOrder) {
        if (offerId !== (0, product_order_core_1.productOrderOfferId)(jobId))
            throw new https_1.HttpsError('failed-precondition', 'Sipariş ödeme kapsamı doğrulanamadı.');
        if (String(job.status ?? '') !== 'payment_pending' || (0, product_order_core_1.productOrderStage)(job) !== 'awaiting_payment') {
            throw new https_1.HttpsError('failed-precondition', 'Sipariş ödeme beklemiyor.');
        }
        const privateSnap = await db().collection('productOrderPrivate').doc(jobId).get();
        if (!privateSnap.exists)
            throw new https_1.HttpsError('not-found', 'Ödeme kapsamı bulunamadı.');
        const orderPrivate = privateSnap.data() ?? {};
        productItemCount = Number(orderPrivate.itemCount ?? 1);
        offer = {
            jobId,
            providerId: job.acceptedProviderId,
            providerAmount: orderPrivate.providerAmount,
            isTestData: job.isTestData === true,
            testRunId: job.testRunId ?? null,
        };
    }
    else {
        const offerSnap = await db().collection('offers').doc(offerId).get();
        if (!offerSnap.exists)
            throw new https_1.HttpsError('not-found', 'Ödeme kapsamı bulunamadı.');
        offer = offerSnap.data() ?? {};
    }
    const organizationId = String(job.organizationId ?? '').trim();
    if (organizationId) {
        // Corporate job — any finance-authorized org member may pay, not just the requester.
        const membership = await (0, organization_membership_1.resolveOrgMembership)(uid, organizationId, {
            actorKey: String(request.data?.actorKey ?? '').trim() || undefined,
            actingRole: String(request.data?.actingRole ?? '').trim() || undefined,
        });
        if (!(0, organization_membership_1.membershipCanFinance)(membership)) {
            throw new https_1.HttpsError('permission-denied', 'Finans yetkisi olmadan ödeme başlatılamaz.');
        }
        if (String(job.approvalStatus ?? '') !== 'approved') {
            throw new https_1.HttpsError('failed-precondition', 'Onaylanmamış talep için ödeme başlatılamaz.');
        }
        if (job.budgetBlocked === true) {
            throw new https_1.HttpsError('failed-precondition', 'Bütçe aşımı nedeniyle ödeme engellendi.');
        }
    }
    else if (String(job.customerId ?? job.userId ?? '') !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu ödeme için yetkiniz yok.');
    }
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
    console.log('IYZICO_CHECKOUT_DEBUG_PRE_LEGAL', { providerId, isTestData: job.isTestData === true });
    try {
        await (0, legal_acceptance_assert_1.assertLegalRequirements)({
            uid,
            actionKey: organizationId ? legal_acceptance_assert_1.LegalProtectedAction.corporatePayment : legal_acceptance_assert_1.LegalProtectedAction.customerPaymentInitiate,
            isTestData: job.isTestData === true,
            testRunId,
            scope: organizationId ? { organizationId, jobId, offerId } : { jobId, offerId },
        });
    }
    catch (legalErr) {
        console.log('IYZICO_CHECKOUT_DEBUG_LEGAL_FAILED', {
            message: legalErr instanceof Error ? legalErr.message : String(legalErr),
            details: legalErr instanceof https_1.HttpsError ? legalErr.details : null,
        });
        throw legalErr;
    }
    (0, legal_release_1.assertLegalReleaseProductionReady)(job.isTestData === true);
    console.log('IYZICO_CHECKOUT_DEBUG_POST_LEGAL');
    let providerFinance = await db().collection('providerFinancePrivate').doc(providerId).get();
    if (providerFinance.exists &&
        !String(providerFinance.data()?.subMerchantKey ?? '').trim() &&
        (0, provider_finance_private_1.isApprovedFinanceProfile)(providerFinance.data() ?? {})) {
        // Approved usta whose iyzico payout account was never opened (e.g. approved
        // before approval started doing it automatically): open it now instead of
        // blocking the customer.
        try {
            await (0, iyzico_submerchant_1.ensureIyzicoSubMerchantForUid)(providerId);
            providerFinance = await db().collection('providerFinancePrivate').doc(providerId).get();
        }
        catch (error) {
            console.error('IYZICO_CHECKOUT_AUTO_SUBMERCHANT_FAILED', { providerId, message: error instanceof Error ? error.message : String(error) });
        }
    }
    const subMerchantKey = String(providerFinance.data()?.subMerchantKey ?? '').trim();
    console.log('IYZICO_CHECKOUT_DEBUG_FINANCE', {
        providerFinanceExists: providerFinance.exists,
        hasSubMerchantKey: Boolean(subMerchantKey),
        financeStatus: providerFinance.data()?.status ?? null,
        approvalStatus: providerFinance.data()?.approvalStatus ?? null,
    });
    if (!providerFinance.exists || !subMerchantKey) {
        await (0, notification_triggers_helpers_1.notifyFinanceProfileIncomplete)({ providerId });
        throw new https_1.HttpsError('failed-precondition', 'Ustanın iyzico ödeme hesabı hazır değil.');
    }
    if (job.isTestData === true) {
        (0, provider_finance_private_1.assertPrivateFinanceIsolation)(providerFinance.data() ?? {}, providerId, testRunId);
    }
    else {
        (0, provider_finance_private_1.assertLiveFinanceOwnership)(providerFinance.data() ?? {}, providerId);
    }
    const approvedProfile = (0, provider_finance_private_1.isApprovedFinanceProfile)(providerFinance.data() ?? {});
    console.log('IYZICO_CHECKOUT_DEBUG_APPROVAL', { approvedProfile });
    if (!approvedProfile) {
        await (0, notification_triggers_helpers_1.notifyFinanceProfileIncomplete)({ providerId });
        throw new https_1.HttpsError('failed-precondition', 'Ustanın vergi ve ödeme profili henüz onaylanmadı.');
    }
    const config = (0, iyzico_config_1.readIyzicoConfig)();
    console.log('IYZICO_CONFIG_DEBUG', {
        baseUrl: config.baseUrl,
        environment: config.environment,
        callbackUrl: config.callbackUrl,
        hasApiKey: Boolean(config.apiKey),
        hasSecretKey: Boolean(config.secretKey),
    });
    (0, iyzico_config_1.assertIyzicoConfigured)(config);
    const paymentEnvironment = (0, iyzico_config_1.assertIyzicoEnvironmentForRecord)(config, job.isTestData === true);
    // An order at an usta's fixed price opened its own district, and its amount is on a server-only record.
    const fixedPriceOrder = !productOrder && (await (0, fixed_price_orders_1.assertFixedPriceOffer)(jobId, offerId, offer));
    const serviceCity = String(job.city ?? '').trim();
    const serviceDistrict = String(job.district ?? '').trim();
    // A request an usta's own district opened can also be paid, even if that usta has left since.
    const openedByUsta = !productOrder && job.marketOpenedBy === usta_opening_1.MARKET_OPENED_BY_USTA;
    if (serviceCity && serviceDistrict && !openedByUsta && !fixedPriceOrder) {
        await (0, market_location_management_1.assertMarketLocationAllowed)({
            city: serviceCity,
            district: serviceDistrict,
            action: 'checkout_init',
            environment: job.isTestData === true ? 'sandbox' : 'live',
            testRunId: job.isTestData === true ? String(job.testRunId ?? '').trim() || undefined : undefined,
        });
    }
    // The chosen appointment is checked again before money moves, and held for 15 minutes.
    const requestedSlot = productOrder ? (0, product_install_slots_1.requestedSlotOf)(job) : null;
    if (requestedSlot) {
        await (0, product_install_slots_1.holdInstallSlot)({ sellerId: providerId, jobId, customerId: uid, slot: requestedSlot });
    }
    const providerMinor = (0, phase12_domain_1.moneyToMinor)((0, cleanza_pricing_1.readProviderAmountFromOffer)(offer));
    const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(providerMinor / 100, await (0, finance_config_1.readFinanceConfig)(), {
        isEmergency: job.isEmergency === true,
        ...(productItemCount != null ? { itemCount: productItemCount } : {}),
    });
    const grossMinor = (0, phase12_domain_1.moneyToMinor)(pricing.customerTotal);
    const platformMinor = grossMinor - providerMinor;
    (0, phase12_domain_1.assertMoneyEquation)(grossMinor, platformMinor, providerMinor);
    if (organizationId) {
        await assertCorporateCheckoutBudgetOk({ jobId, job, finalAmount: pricing.customerTotal });
    }
    const paymentId = `iyz_${jobId}_${offerId}`;
    const paymentRef = db().collection('payments').doc(paymentId);
    const privateRef = db().collection('paymentPrivate').doc(paymentId);
    const existing = await paymentRef.get();
    const existingPrivate = await privateRef.get();
    // Money already taken for this offer: a second page would charge the card twice.
    if (existing.exists && exports.SETTLED_PAYMENT_STATES.has(String(existing.data()?.state))) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş için ödeme zaten alındı.');
    }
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
    // Buyer data is checked BEFORE the init lease is taken: a missing field used
    // to leave the payment locked in initialization_pending for the lease window.
    console.log('IYZICO_CHECKOUT_DEBUG_USER_FIELDS', {
        hasFullName: Boolean(user.fullName),
        hasIdentityNumber: user.hasPaymentIdentity === true ||
            Boolean(user.identityNumber),
        hasPhoneNumber: Boolean(user.phoneNumber),
        hasEmail: Boolean(user.email),
        hasVerifiedAddress: Boolean(user.verifiedAddress),
        hasCity: Boolean(user.city),
    });
    const fullName = required(user, 'fullName', 'Ödeme için ad soyad bilgisi gereklidir.');
    const { name, surname } = splitName(fullName);
    // A product order may be paid without a T.C. kimlik numarası; a service job may not.
    const identityNumber = required({
        identityNumber: (0, customer_identity_private_1.checkoutIdentityNumber)(await (0, customer_identity_private_1.readCustomerIdentityNumber)(uid, user), productOrder),
    }, 'identityNumber', 'Ödeme için doğrulanmış kimlik bilgisi gereklidir.');
    const phone = required(user, 'phoneNumber', 'Ödeme için doğrulanmış telefon gereklidir.');
    const email = required(user, 'email', 'Ödeme için doğrulanmış e-posta gereklidir.');
    const address = required(user, 'verifiedAddress', 'Ödeme için doğrulanmış fatura adresi gereklidir.');
    const city = required(user, 'city', 'Ödeme için şehir bilgisi gereklidir.');
    const leaseUntil = admin.firestore.Timestamp.fromMillis(Date.now() + 120000);
    const acquired = await db().runTransaction(async (transaction) => {
        const current = await transaction.get(paymentRef);
        const data = current.data() ?? {};
        const activeLease = data.state === 'initialization_pending' &&
            Number(data.initializationLeaseUntil?.toMillis?.() ?? 0) > Date.now();
        if (activeLease || exports.SETTLED_PAYMENT_STATES.has(String(data.state)))
            return false;
        transaction.set(paymentRef, {
            paymentIntentId: paymentId,
            customerId: uid,
            providerId,
            jobId,
            offerId,
            organizationId: organizationId || null,
            state: 'initialization_pending',
            initializationLeaseUntil: leaseUntil,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
        return true;
    });
    if (!acquired) {
        return { paymentIntentId: paymentId, paymentPageUrl: null, state: 'initialization_pending', idempotent: true };
    }
    const now = admin.firestore.FieldValue.serverTimestamp();
    const conversationId = `conv_${paymentId}`;
    const basketId = `basket_${paymentId}`;
    await paymentRef.set({
        paymentIntentId: paymentId,
        customerId: uid,
        providerId,
        jobId,
        offerId,
        organizationId: organizationId || null,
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
        buyer: { id: uid, name, surname, gsmNumber: phone, email, identityNumber, registrationAddress: address, ip: (0, payment_helpers_1.resolveClientIp)(request.rawRequest), city, country: 'Turkey' },
        billingAddress: { contactName: fullName, city, country: 'Turkey', address },
        basketItems: [{ id: paymentId, name: String(job.title ?? 'Cleanza Hizmeti'), category1: productOrder ? 'Ürün ve Montaj' : 'Hizmet', itemType: Iyzipay.BASKET_ITEM_TYPE.VIRTUAL, price: (0, phase12_domain_1.minorToMoney)(grossMinor), subMerchantKey, subMerchantPrice: (0, phase12_domain_1.minorToMoney)(providerMinor) }],
    });
    if (result.status !== 'success' || !result.token || !result.paymentPageUrl) {
        console.log('IYZICO_CHECKOUT_DEBUG_REJECTED', {
            status: result.status,
            errorCode: result.errorCode,
            errorMessage: result.errorMessage,
            errorGroup: result.errorGroup,
            hasToken: Boolean(result.token),
            hasPaymentPageUrl: Boolean(result.paymentPageUrl),
        });
        await paymentRef.update({ state: 'failed', updatedAt: now });
        throw new https_1.HttpsError('failed-precondition', 'Ödeme sayfası başlatılamadı. Lütfen tekrar deneyin.');
    }
    const checkoutExpiresAt = admin.firestore.Timestamp.fromMillis(Date.now() + Number(result.tokenExpireTime ?? 1800) * 1000);
    await privateRef.set({ paymentIntentId: paymentId, iyzicoToken: result.token, paymentPageUrl: result.paymentPageUrl, checkoutExpiresAt, conversationId, basketId, createdAt: now, updatedAt: now });
    await paymentRef.update({ state: 'awaiting_customer_payment', checkoutExpiresAt, updatedAt: now });
    await db().collection('paymentAuditEvents').add({ paymentIntentId: paymentId, eventType: 'payment_initialized', correlationId: conversationId, environment: paymentEnvironment, isTestData: job.isTestData === true, testRunId: testRunId || null, createdAt: now });
    return { paymentIntentId: paymentId, paymentPageUrl: result.paymentPageUrl, expiresAt: checkoutExpiresAt, state: 'awaiting_customer_payment', idempotent: false };
}
exports.createIyzicoCheckoutSession = (0, https_1.onCall)({ region: callable_regions_1.PRODUCT_PAGE_CALLABLE_REGIONS, secrets: [iyzico_config_1.IYZICO_API_KEY, iyzico_config_1.IYZICO_SECRET_KEY, ...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS], enforceAppCheck: true }, createIyzicoCheckoutSessionHandler);
