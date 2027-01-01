import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { PRODUCT_PAGE_CALLABLE_REGIONS } from '../config/callable_regions';
import { assertLegalRequirements, LegalProtectedAction } from '../legal/legal_acceptance_assert';
import { assertLegalReleaseProductionReady } from '../legal/legal_release';
import { calculateCleanzaPricing, readProviderAmountFromOffer } from '../pricing/cleanza_pricing';
import { readFinanceConfig } from '../pricing/finance_config';
import { assertIyzicoConfigured, assertIyzicoEnvironmentForRecord, IYZICO_API_KEY, IYZICO_SECRET_KEY, readIyzicoConfig } from './iyzico_config';
import { createIyzicoClient, initializeCheckoutForm } from './iyzico_client';
import { assertMoneyEquation, isStrictIsolatedTest, minorToMoney, moneyToMinor } from './phase12_domain';
import { resolveClientIp } from './payment_helpers';
import { assertLiveFinanceOwnership, assertPrivateFinanceIsolation, isApprovedFinanceProfile } from './provider_finance_private';
import { assertMarketLocationAllowed } from '../admin/market_location_management';
import { MARKET_OPENED_BY_USTA } from '../marketplace/usta_opening';
import { assertFixedPriceOffer } from '../marketplace/fixed_price_orders';
import { membershipCanFinance, resolveOrgMembership } from '../marketplace/organization_membership';
import { assertCumulativeBudget } from '../marketplace/corporate_recurring_system';
import { ensureIyzicoSubMerchantForUid } from './iyzico_submerchant';
import { checkoutIdentityNumber, readCustomerIdentityNumber } from './customer_identity_private';
import { notifyFinanceProfileIncomplete } from '../notifications/notification_triggers_helpers';
import { isProductInstallJob, productOrderOfferId, productOrderStage } from '../marketplace/product_order_core';
import { holdInstallSlot, requestedSlotOf } from '../marketplace/product_install_slots';
import { isCancelledJobStatus } from '../marketplace/job_cancelled_statuses';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const Iyzipay = require('iyzipay');

type CheckoutRequest = {
  jobId?: string;
  offerId?: string;
  purpose?: string;
  actorKey?: string;
  actingRole?: string;
};
const db = () => admin.firestore();

/** States in which the customer's money is held or already passed on. */
export const SETTLED_PAYMENT_STATES: ReadonlySet<string> = new Set([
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
async function assertCorporateCheckoutBudgetOk(params: {
  jobId: string;
  job: Record<string, unknown>;
  finalAmount: number;
}): Promise<void> {
  const { jobId, job, finalAmount } = params;
  const budgetPolicy = (job.budgetPolicy || {}) as Record<string, unknown>;
  const perRequestLimit =
    typeof budgetPolicy.perRequestLimit === 'number' ? budgetPolicy.perRequestLimit : null;
  const reservationId = `bres_${jobId}`;
  const jobRef = db().collection('jobs').doc(jobId);
  if (perRequestLimit != null && finalAmount > perRequestLimit) {
    await jobRef.update({
      budgetBlocked: true,
      budgetBlockReason: 'per_request_limit_checkout',
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    throw new HttpsError(
      'failed-precondition',
      'Bütçe aşımı: kabul edilen teklif tutarı limiti aşıyor',
      { code: 'PER_REQUEST_BUDGET_EXCEEDED' },
    );
  }
  try {
    await assertCumulativeBudget({
      organizationId: String(job.organizationId ?? ''),
      serviceLocationId: String(job.serviceLocationId ?? ''),
      categoryId: String(job.category ?? job.serviceId ?? ''),
      amount: finalAmount,
      budgetPolicy,
      excludeReservationId: reservationId,
    });
  } catch (error) {
    await jobRef.update({
      budgetBlocked: true,
      budgetBlockReason:
        error instanceof HttpsError
          ? String((error.details as { code?: string })?.code ?? 'cumulative_limit_checkout')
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
function required(data: Record<string, unknown>, key: string, message: string): string {
  const value = String(data[key] ?? '').trim();
  if (!value) {
    throw new HttpsError('failed-precondition', message, {
      code: 'CUSTOMER_KYC_REQUIRED',
      field: key,
    });
  }
  return value;
}

function splitName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) {
    throw new HttpsError('failed-precondition', 'Ödeme için ad ve soyad bilgisi gereklidir.', {
      code: 'CUSTOMER_KYC_REQUIRED',
      field: 'fullName',
    });
  }
  return { name: parts.slice(0, -1).join(' '), surname: parts[parts.length - 1] };
}

export async function createIyzicoCheckoutSessionHandler(request: CallableRequest<CheckoutRequest>) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const uid = request.auth.uid;
  const jobId = String(request.data?.jobId ?? '').trim();
  const offerId = String(request.data?.offerId ?? '').trim();
  if (!jobId || !offerId) throw new HttpsError('invalid-argument', 'İş ve teklif bilgisi zorunludur.');

  const [jobSnap, userSnap] = await Promise.all([
    db().collection('jobs').doc(jobId).get(),
    db().collection('users').doc(uid).get(),
  ]);
  if (!jobSnap.exists) throw new HttpsError('not-found', 'Ödeme kapsamı bulunamadı.');
  const job = jobSnap.data() ?? {};
  const user = userSnap.data() ?? {};
  if (isCancelledJobStatus(job.status)) {
    throw new HttpsError('failed-precondition', 'Bu talep iptal edildiği için ödeme alınamaz.');
  }
  // Ürün + montaj siparişi: teklif kaydı yok (acceptedOfferId = product_<jobId>);
  // usta tutarı ve adet sunucuya özel productOrderPrivate/{jobId}'den okunur.
  const productOrder = isProductInstallJob(job);
  let offer: Record<string, unknown>;
  let productItemCount: number | undefined;
  if (productOrder) {
    if (offerId !== productOrderOfferId(jobId)) throw new HttpsError('failed-precondition', 'Sipariş ödeme kapsamı doğrulanamadı.');
    if (String(job.status ?? '') !== 'payment_pending' || productOrderStage(job) !== 'awaiting_payment') {
      throw new HttpsError('failed-precondition', 'Sipariş ödeme beklemiyor.');
    }
    const privateSnap = await db().collection('productOrderPrivate').doc(jobId).get();
    if (!privateSnap.exists) throw new HttpsError('not-found', 'Ödeme kapsamı bulunamadı.');
    const orderPrivate = privateSnap.data() ?? {};
    productItemCount = Number(orderPrivate.itemCount ?? 1);
    offer = {
      jobId,
      providerId: job.acceptedProviderId,
      providerAmount: orderPrivate.providerAmount,
      isTestData: job.isTestData === true,
      testRunId: job.testRunId ?? null,
    };
  } else {
    const offerSnap = await db().collection('offers').doc(offerId).get();
    if (!offerSnap.exists) throw new HttpsError('not-found', 'Ödeme kapsamı bulunamadı.');
    offer = offerSnap.data() ?? {};
  }
  const organizationId = String(job.organizationId ?? '').trim();
  if (organizationId) {
    // Corporate job — any finance-authorized org member may pay, not just the requester.
    const membership = await resolveOrgMembership(uid, organizationId, {
      actorKey: String(request.data?.actorKey ?? '').trim() || undefined,
      actingRole: String(request.data?.actingRole ?? '').trim() || undefined,
    });
    if (!membershipCanFinance(membership)) {
      throw new HttpsError('permission-denied', 'Finans yetkisi olmadan ödeme başlatılamaz.');
    }
    if (String(job.approvalStatus ?? '') !== 'approved') {
      throw new HttpsError('failed-precondition', 'Onaylanmamış talep için ödeme başlatılamaz.');
    }
    if (job.budgetBlocked === true) {
      throw new HttpsError('failed-precondition', 'Bütçe aşımı nedeniyle ödeme engellendi.');
    }
  } else if (String(job.customerId ?? job.userId ?? '') !== uid) {
    throw new HttpsError('permission-denied', 'Bu ödeme için yetkiniz yok.');
  }
  if (String(offer.jobId ?? '') !== jobId) throw new HttpsError('failed-precondition', 'Teklif iş ilişkisi doğrulanamadı.');
  const providerId = String(offer.providerId ?? '').trim();
  if (!providerId) throw new HttpsError('failed-precondition', 'Usta ilişkisi doğrulanamadı.');
  const selectedOffer = String(job.acceptedOfferId ?? job.selectedOfferId ?? '').trim();
  if (selectedOffer && selectedOffer !== offerId) throw new HttpsError('failed-precondition', 'Seçili teklif doğrulanamadı.');

  const testRunId = String(job.testRunId ?? '').trim();
  if (job.isTestData === true && (
    !isStrictIsolatedTest(user, testRunId) ||
    offer.isTestData !== true ||
    String(offer.testRunId ?? '') !== testRunId
  )) {
    throw new HttpsError('permission-denied', 'Test ödeme izolasyonu doğrulanamadı.');
  }
  console.log('IYZICO_CHECKOUT_DEBUG_PRE_LEGAL', { providerId, isTestData: job.isTestData === true });
  try {
    await assertLegalRequirements({
      uid,
      actionKey: organizationId ? LegalProtectedAction.corporatePayment : LegalProtectedAction.customerPaymentInitiate,
      isTestData: job.isTestData === true,
      testRunId,
      scope: organizationId ? { organizationId, jobId, offerId } : { jobId, offerId },
    });
  } catch (legalErr) {
    console.log('IYZICO_CHECKOUT_DEBUG_LEGAL_FAILED', {
      message: legalErr instanceof Error ? legalErr.message : String(legalErr),
      details: legalErr instanceof HttpsError ? legalErr.details : null,
    });
    throw legalErr;
  }
  assertLegalReleaseProductionReady(job.isTestData === true);
  console.log('IYZICO_CHECKOUT_DEBUG_POST_LEGAL');

  let providerFinance = await db().collection('providerFinancePrivate').doc(providerId).get();
  if (
    providerFinance.exists &&
    !String(providerFinance.data()?.subMerchantKey ?? '').trim() &&
    isApprovedFinanceProfile(providerFinance.data() ?? {})
  ) {
    // Approved usta whose iyzico payout account was never opened (e.g. approved
    // before approval started doing it automatically): open it now instead of
    // blocking the customer.
    try {
      await ensureIyzicoSubMerchantForUid(providerId);
      providerFinance = await db().collection('providerFinancePrivate').doc(providerId).get();
    } catch (error) {
      console.error('IYZICO_CHECKOUT_AUTO_SUBMERCHANT_FAILED', {providerId, message: error instanceof Error ? error.message : String(error)});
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
    await notifyFinanceProfileIncomplete({ providerId });
    throw new HttpsError('failed-precondition', 'Ustanın iyzico ödeme hesabı hazır değil.');
  }
  if (job.isTestData === true) {
    assertPrivateFinanceIsolation(providerFinance.data() ?? {}, providerId, testRunId);
  } else {
    assertLiveFinanceOwnership(providerFinance.data() ?? {}, providerId);
  }
  const approvedProfile = isApprovedFinanceProfile(providerFinance.data() ?? {});
  console.log('IYZICO_CHECKOUT_DEBUG_APPROVAL', { approvedProfile });
  if (!approvedProfile) {
    await notifyFinanceProfileIncomplete({ providerId });
    throw new HttpsError('failed-precondition', 'Ustanın vergi ve ödeme profili henüz onaylanmadı.');
  }
  const config = readIyzicoConfig();
  console.log('IYZICO_CONFIG_DEBUG', {
    baseUrl: config.baseUrl,
    environment: config.environment,
    callbackUrl: config.callbackUrl,
    hasApiKey: Boolean(config.apiKey),
    hasSecretKey: Boolean(config.secretKey),
  });
  assertIyzicoConfigured(config);
  const paymentEnvironment = assertIyzicoEnvironmentForRecord(
    config,
    job.isTestData === true,
  );

  // An order at an usta's fixed price opened its own district, and its amount is on a server-only record.
  const fixedPriceOrder = !productOrder && (await assertFixedPriceOffer(jobId, offerId, offer));

  const serviceCity = String(job.city ?? '').trim();
  const serviceDistrict = String(job.district ?? '').trim();
  // A request an usta's own district opened can also be paid, even if that usta has left since.
  const openedByUsta = !productOrder && job.marketOpenedBy === MARKET_OPENED_BY_USTA;
  if (serviceCity && serviceDistrict && !openedByUsta && !fixedPriceOrder) {
    await assertMarketLocationAllowed({
      city: serviceCity,
      district: serviceDistrict,
      action: 'checkout_init',
      environment: job.isTestData === true ? 'sandbox' : 'live',
      testRunId: job.isTestData === true ? String(job.testRunId ?? '').trim() || undefined : undefined,
    });
  }

  // The chosen appointment is checked again before money moves, and held for 15 minutes.
  const requestedSlot = productOrder ? requestedSlotOf(job) : null;
  if (requestedSlot) {
    await holdInstallSlot({ sellerId: providerId, jobId, customerId: uid, slot: requestedSlot });
  }

  const providerMinor = moneyToMinor(readProviderAmountFromOffer(offer));
  const pricing = calculateCleanzaPricing(providerMinor / 100, await readFinanceConfig(), {
    isEmergency: job.isEmergency === true,
    ...(productItemCount != null ? { itemCount: productItemCount } : {}),
  });
  const grossMinor = moneyToMinor(pricing.customerTotal);
  const platformMinor = grossMinor - providerMinor;
  assertMoneyEquation(grossMinor, platformMinor, providerMinor);

  if (organizationId) {
    await assertCorporateCheckoutBudgetOk({ jobId, job, finalAmount: pricing.customerTotal });
  }

  const paymentId = `iyz_${jobId}_${offerId}`;
  const paymentRef = db().collection('payments').doc(paymentId);
  const privateRef = db().collection('paymentPrivate').doc(paymentId);
  const existing = await paymentRef.get();
  const existingPrivate = await privateRef.get();
  // Money already taken for this offer: a second page would charge the card twice.
  if (existing.exists && SETTLED_PAYMENT_STATES.has(String(existing.data()?.state))) {
    throw new HttpsError('failed-precondition', 'Bu iş için ödeme zaten alındı.');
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
    hasFullName: Boolean((user as Record<string, unknown>).fullName),
    hasIdentityNumber: (user as Record<string, unknown>).hasPaymentIdentity === true ||
      Boolean((user as Record<string, unknown>).identityNumber),
    hasPhoneNumber: Boolean((user as Record<string, unknown>).phoneNumber),
    hasEmail: Boolean((user as Record<string, unknown>).email),
    hasVerifiedAddress: Boolean((user as Record<string, unknown>).verifiedAddress),
    hasCity: Boolean((user as Record<string, unknown>).city),
  });
  const fullName = required(user, 'fullName', 'Ödeme için ad soyad bilgisi gereklidir.');
  const { name, surname } = splitName(fullName);
  // A product order may be paid without a T.C. kimlik numarası; a service job may not.
  const identityNumber = required(
    {
      identityNumber: checkoutIdentityNumber(
        await readCustomerIdentityNumber(uid, user as Record<string, unknown>),
        productOrder,
      ),
    },
    'identityNumber',
    'Ödeme için doğrulanmış kimlik bilgisi gereklidir.',
  );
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
    if (activeLease || SETTLED_PAYMENT_STATES.has(String(data.state))) return false;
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
    }, {merge: true});
    return true;
  });
  if (!acquired) {
    return {paymentIntentId: paymentId, paymentPageUrl: null, state: 'initialization_pending', idempotent: true};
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
    platformFeeNetMinor: moneyToMinor(pricing.platformFeeNet),
    platformFeeVatMinor: moneyToMinor(pricing.platformFeeVat),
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

  const result = await initializeCheckoutForm(createIyzicoClient(config), {
    locale: Iyzipay.LOCALE.TR,
    conversationId,
    price: minorToMoney(grossMinor),
    paidPrice: minorToMoney(grossMinor),
    currency: Iyzipay.CURRENCY.TRY,
    basketId,
    paymentGroup: Iyzipay.PAYMENT_GROUP.PRODUCT,
    callbackUrl: config.callbackUrl,
    enabledInstallments: [1, 2, 3, 6, 9],
    buyer: { id: uid, name, surname, gsmNumber: phone, email, identityNumber, registrationAddress: address, ip: resolveClientIp(request.rawRequest), city, country: 'Turkey' },
    billingAddress: { contactName: fullName, city, country: 'Turkey', address },
    basketItems: [{ id: paymentId, name: String(job.title ?? 'Cleanza Hizmeti'), category1: productOrder ? 'Ürün ve Montaj' : 'Hizmet', itemType: Iyzipay.BASKET_ITEM_TYPE.VIRTUAL, price: minorToMoney(grossMinor), subMerchantKey, subMerchantPrice: minorToMoney(providerMinor) }],
  });
  if (result.status !== 'success' || !result.token || !result.paymentPageUrl) {
    console.log('IYZICO_CHECKOUT_DEBUG_REJECTED', {
      status: result.status,
      errorCode: (result as Record<string, unknown>).errorCode,
      errorMessage: (result as Record<string, unknown>).errorMessage,
      errorGroup: (result as Record<string, unknown>).errorGroup,
      hasToken: Boolean(result.token),
      hasPaymentPageUrl: Boolean(result.paymentPageUrl),
    });
    await paymentRef.update({ state: 'failed', updatedAt: now });
    throw new HttpsError('failed-precondition', 'Ödeme sayfası başlatılamadı. Lütfen tekrar deneyin.');
  }
  const checkoutExpiresAt = admin.firestore.Timestamp.fromMillis(Date.now() + Number(result.tokenExpireTime ?? 1800) * 1000);
  await privateRef.set({ paymentIntentId: paymentId, iyzicoToken: result.token, paymentPageUrl: result.paymentPageUrl, checkoutExpiresAt, conversationId, basketId, createdAt: now, updatedAt: now });
  await paymentRef.update({ state: 'awaiting_customer_payment', checkoutExpiresAt, updatedAt: now });
  await db().collection('paymentAuditEvents').add({ paymentIntentId: paymentId, eventType: 'payment_initialized', correlationId: conversationId, environment: paymentEnvironment, isTestData: job.isTestData === true, testRunId: testRunId || null, createdAt: now });
  return { paymentIntentId: paymentId, paymentPageUrl: result.paymentPageUrl, expiresAt: checkoutExpiresAt, state: 'awaiting_customer_payment', idempotent: false };
}

export const createIyzicoCheckoutSession = onCall(
  { region: PRODUCT_PAGE_CALLABLE_REGIONS, secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY, ...NOTIFICATION_CHANNEL_SECRETS], enforceAppCheck: true },
  createIyzicoCheckoutSessionHandler,
);
