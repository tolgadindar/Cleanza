import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertLegalRequirements, LegalProtectedAction } from '../legal/legal_acceptance_assert';
import { calculateCleanzaPricing, readProviderAmountFromOffer } from '../pricing/cleanza_pricing';
import { readFinanceConfig } from '../pricing/finance_config';
import { assertIyzicoConfigured, IYZICO_API_KEY, IYZICO_SECRET_KEY, readIyzicoConfig } from './iyzico_config';
import { createIyzicoClient, initializeCheckoutForm } from './iyzico_client';
import { assertMoneyEquation, isStrictIsolatedTest, minorToMoney, moneyToMinor } from './phase12_domain';
import { resolveClientIp } from './payment_helpers';
import { assertPrivateFinanceIsolation, isApprovedFinanceProfile } from './provider_finance_private';
import { assertMarketLocationAllowed } from '../admin/market_location_management';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const Iyzipay = require('iyzipay');

type CheckoutRequest = { jobId?: string; offerId?: string; purpose?: string };
const db = () => admin.firestore();

function required(data: Record<string, unknown>, key: string, message: string): string {
  const value = String(data[key] ?? '').trim();
  if (!value) throw new HttpsError('failed-precondition', message);
  return value;
}

function splitName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) throw new HttpsError('failed-precondition', 'Ödeme için ad ve soyad bilgisi gereklidir.');
  return { name: parts.slice(0, -1).join(' '), surname: parts[parts.length - 1] };
}

export async function createIyzicoCheckoutSessionHandler(request: CallableRequest<CheckoutRequest>) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const uid = request.auth.uid;
  const jobId = String(request.data?.jobId ?? '').trim();
  const offerId = String(request.data?.offerId ?? '').trim();
  if (!jobId || !offerId) throw new HttpsError('invalid-argument', 'İş ve teklif bilgisi zorunludur.');

  const [jobSnap, offerSnap, userSnap] = await Promise.all([
    db().collection('jobs').doc(jobId).get(),
    db().collection('offers').doc(offerId).get(),
    db().collection('users').doc(uid).get(),
  ]);
  if (!jobSnap.exists || !offerSnap.exists) throw new HttpsError('not-found', 'Ödeme kapsamı bulunamadı.');
  const job = jobSnap.data() ?? {};
  const offer = offerSnap.data() ?? {};
  const user = userSnap.data() ?? {};
  if (String(job.customerId ?? job.userId ?? '') !== uid) throw new HttpsError('permission-denied', 'Bu ödeme için yetkiniz yok.');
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
  await assertLegalRequirements({
    uid,
    actionKey: LegalProtectedAction.customerPaymentInitiate,
    isTestData: job.isTestData === true,
    testRunId,
    scope: { jobId, offerId },
  });

  const providerFinance = await db().collection('providerFinancePrivate').doc(providerId).get();
  const subMerchantKey = String(providerFinance.data()?.subMerchantKey ?? '').trim();
  if (!providerFinance.exists || !subMerchantKey) {
    throw new HttpsError('failed-precondition', 'Ustanın iyzico ödeme hesabı hazır değil.');
  }
  assertPrivateFinanceIsolation(providerFinance.data() ?? {}, providerId, testRunId);
  if (!isApprovedFinanceProfile(providerFinance.data() ?? {})) {
    throw new HttpsError('failed-precondition', 'Ustanın vergi ve ödeme profili henüz onaylanmadı.');
  }

  const serviceCity = String(job.city ?? '').trim();
  const serviceDistrict = String(job.district ?? '').trim();
  if (serviceCity && serviceDistrict) {
    await assertMarketLocationAllowed({
      city: serviceCity,
      district: serviceDistrict,
      action: 'checkout_init',
      environment: job.isTestData === true ? 'sandbox' : 'live',
      testRunId: job.isTestData === true ? String(job.testRunId ?? '').trim() || undefined : undefined,
    });
  }

  const providerMinor = moneyToMinor(readProviderAmountFromOffer(offer));
  const pricing = calculateCleanzaPricing(providerMinor / 100, await readFinanceConfig());
  const grossMinor = moneyToMinor(pricing.customerTotal);
  const platformMinor = grossMinor - providerMinor;
  assertMoneyEquation(grossMinor, platformMinor, providerMinor);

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
    if (activeLease) return false;
    transaction.set(paymentRef, {
      paymentIntentId: paymentId,
      customerId: uid,
      providerId,
      jobId,
      offerId,
      state: 'initialization_pending',
      initializationLeaseUntil: leaseUntil,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, {merge: true});
    return true;
  });
  if (!acquired) {
    return {paymentIntentId: paymentId, paymentPageUrl: null, state: 'initialization_pending', idempotent: true};
  }

  const fullName = required(user, 'fullName', 'Ödeme için ad soyad bilgisi gereklidir.');
  const { name, surname } = splitName(fullName);
  const identityNumber = required(user, 'identityNumber', 'Ödeme için doğrulanmış kimlik bilgisi gereklidir.');
  const phone = required(user, 'phoneNumber', 'Ödeme için doğrulanmış telefon gereklidir.');
  const email = required(user, 'email', 'Ödeme için doğrulanmış e-posta gereklidir.');
  const address = required(user, 'verifiedAddress', 'Ödeme için doğrulanmış fatura adresi gereklidir.');
  const city = required(user, 'city', 'Ödeme için şehir bilgisi gereklidir.');

  const config = readIyzicoConfig();
  assertIyzicoConfigured(config);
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
    basketItems: [{ id: paymentId, name: String(job.title ?? 'Cleanza Hizmeti'), category1: 'Hizmet', itemType: Iyzipay.BASKET_ITEM_TYPE.VIRTUAL, price: minorToMoney(grossMinor), subMerchantKey, subMerchantPrice: minorToMoney(providerMinor) }],
  });
  if (result.status !== 'success' || !result.token || !result.paymentPageUrl) {
    await paymentRef.update({ state: 'failed', updatedAt: now });
    throw new HttpsError('failed-precondition', 'Ödeme sayfası başlatılamadı. Lütfen tekrar deneyin.');
  }
  const checkoutExpiresAt = admin.firestore.Timestamp.fromMillis(Date.now() + Number(result.tokenExpireTime ?? 1800) * 1000);
  await privateRef.set({ paymentIntentId: paymentId, iyzicoToken: result.token, paymentPageUrl: result.paymentPageUrl, checkoutExpiresAt, conversationId, basketId, createdAt: now, updatedAt: now });
  await paymentRef.update({ state: 'awaiting_customer_payment', checkoutExpiresAt, updatedAt: now });
  await db().collection('paymentAuditEvents').add({ paymentIntentId: paymentId, eventType: 'payment_initialized', correlationId: conversationId, environment: 'sandbox', isTestData: job.isTestData === true, testRunId: testRunId || null, createdAt: now });
  return { paymentIntentId: paymentId, paymentPageUrl: result.paymentPageUrl, expiresAt: checkoutExpiresAt, state: 'awaiting_customer_payment', idempotent: false };
}

export const createIyzicoCheckoutSession = onCall(
  { secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY], enforceAppCheck: true },
  createIyzicoCheckoutSessionHandler,
);
