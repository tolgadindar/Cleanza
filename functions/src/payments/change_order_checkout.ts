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
import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertLegalRequirements, LegalProtectedAction } from '../legal/legal_acceptance_assert';
import { assertLegalReleaseProductionReady } from '../legal/legal_release';
import { calculateCleanzaPricing } from '../pricing/cleanza_pricing';
import { readFinanceConfig } from '../pricing/finance_config';
import { assertIyzicoConfigured, assertIyzicoEnvironmentForRecord, IYZICO_API_KEY, IYZICO_SECRET_KEY, readIyzicoConfig } from './iyzico_config';
import { createIyzicoClient, initializeCheckoutForm } from './iyzico_client';
import { assertMoneyEquation, isStrictIsolatedTest, minorToMoney, moneyToMinor } from './phase12_domain';
import { resolveClientIp } from './payment_helpers';
import { assertLiveFinanceOwnership, assertPrivateFinanceIsolation, isApprovedFinanceProfile } from './provider_finance_private';
import { readCustomerIdentityNumber } from './customer_identity_private';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const Iyzipay = require('iyzipay');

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

export async function createChangeOrderCheckoutSessionHandler(
  request: CallableRequest<{ changeOrderId?: string }>,
) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const uid = request.auth.uid;
  const changeOrderId = String(request.data?.changeOrderId ?? '').trim();
  if (!changeOrderId) throw new HttpsError('invalid-argument', 'changeOrderId gerekli.');

  const coRef = db().collection('contractChangeOrders').doc(changeOrderId);
  const coSnap = await coRef.get();
  if (!coSnap.exists) throw new HttpsError('not-found', 'Ek iş kaydı bulunamadı.');
  const co = coSnap.data() ?? {};

  const status = String(co.status ?? '');
  if (status === 'activated') {
    return { changeOrderId, paymentPageUrl: null, state: 'activated', idempotent: true };
  }
  if (status === 'rejected' || status === 'cancelled') {
    throw new HttpsError('failed-precondition', 'İptal/reddedilmiş ek iş için ödeme başlatılamaz.');
  }
  if (status !== 'accepted' && status !== 'awaiting_mock_payment') {
    throw new HttpsError('failed-precondition', 'Ek iş henüz kabul edilmedi.');
  }

  const jobId = String(co.jobId ?? co.parentJobId ?? '').trim();
  if (!jobId) throw new HttpsError('failed-precondition', 'Ek iş bir işe bağlı değil.');
  const [jobSnap, userSnap] = await Promise.all([
    db().collection('jobs').doc(jobId).get(),
    db().collection('users').doc(uid).get(),
  ]);
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  const job = jobSnap.data() ?? {};
  const user = userSnap.data() ?? {};

  if (job.organizationId) {
    throw new HttpsError(
      'failed-precondition',
      'Kurumsal işler için ek iş ödemesi henüz desteklenmiyor.',
    );
  }
  if (String(job.customerId ?? job.userId ?? '') !== uid) {
    throw new HttpsError('permission-denied', 'Bu ödeme için yetkiniz yok.');
  }

  const providerId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
  if (!providerId) throw new HttpsError('failed-precondition', 'Usta ilişkisi doğrulanamadı.');

  const oldPrice = Number(
    (co.oldPriceSnapshot as Record<string, unknown> | null)?.amount ?? co.oldPriceSnapshot ?? 0,
  );
  const newPrice = Number(
    (co.newPriceSnapshot as Record<string, unknown> | null)?.amount ?? co.newPriceSnapshot ?? 0,
  );
  const deltaProviderAmount = newPrice - oldPrice;
  if (!Number.isFinite(deltaProviderAmount) || deltaProviderAmount <= 0) {
    throw new HttpsError(
      'failed-precondition',
      'Bu ek işin ödeme gerektiren bir fiyat farkı yok.',
    );
  }

  const testRunId = String(job.testRunId ?? '').trim();
  if (job.isTestData === true && !isStrictIsolatedTest(user, testRunId)) {
    throw new HttpsError('permission-denied', 'Test ödeme izolasyonu doğrulanamadı.');
  }
  await assertLegalRequirements({
    uid,
    actionKey: LegalProtectedAction.customerPaymentInitiate,
    isTestData: job.isTestData === true,
    testRunId,
    scope: { jobId, changeOrderId },
  });
  assertLegalReleaseProductionReady(job.isTestData === true);

  const providerFinance = await db().collection('providerFinancePrivate').doc(providerId).get();
  const subMerchantKey = String(providerFinance.data()?.subMerchantKey ?? '').trim();
  if (!providerFinance.exists || !subMerchantKey) {
    throw new HttpsError('failed-precondition', 'Ustanın iyzico ödeme hesabı hazır değil.');
  }
  if (job.isTestData === true) {
    assertPrivateFinanceIsolation(providerFinance.data() ?? {}, providerId, testRunId);
  } else {
    assertLiveFinanceOwnership(providerFinance.data() ?? {}, providerId);
  }
  if (!isApprovedFinanceProfile(providerFinance.data() ?? {})) {
    throw new HttpsError('failed-precondition', 'Ustanın vergi ve ödeme profili henüz onaylanmadı.');
  }
  const config = readIyzicoConfig();
  assertIyzicoConfigured(config);
  const paymentEnvironment = assertIyzicoEnvironmentForRecord(
    config,
    job.isTestData === true,
  );

  const providerMinor = moneyToMinor(deltaProviderAmount);
  const pricing = calculateCleanzaPricing(providerMinor / 100, await readFinanceConfig());
  const grossMinor = moneyToMinor(pricing.customerTotal);
  const platformMinor = grossMinor - providerMinor;
  assertMoneyEquation(grossMinor, platformMinor, providerMinor);

  const paymentId = `iyzco_${changeOrderId}`;
  const paymentRef = db().collection('payments').doc(paymentId);
  const privateRef = db().collection('paymentPrivate').doc(paymentId);
  const existing = await paymentRef.get();
  const existingPrivate = await privateRef.get();
  const expiresAt = existingPrivate.data()?.checkoutExpiresAt?.toMillis?.() ?? 0;
  if (
    existing.exists &&
    ['awaiting_customer_payment', 'verification_pending'].includes(String(existing.data()?.state)) &&
    expiresAt > Date.now()
  ) {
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
    const activeLease =
      data.state === 'initialization_pending' &&
      Number(data.initializationLeaseUntil?.toMillis?.() ?? 0) > Date.now();
    if (activeLease) return false;
    transaction.set(
      paymentRef,
      {
        paymentIntentId: paymentId,
        paymentType: 'change_order',
        changeOrderId,
        customerId: uid,
        providerId,
        jobId,
        state: 'initialization_pending',
        initializationLeaseUntil: leaseUntil,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return true;
  });
  if (!acquired) {
    return { paymentIntentId: paymentId, paymentPageUrl: null, state: 'initialization_pending', idempotent: true };
  }

  const fullName = required(user, 'fullName', 'Ödeme için ad soyad bilgisi gereklidir.');
  const { name, surname } = splitName(fullName);
  const identityNumber = required(
    { identityNumber: await readCustomerIdentityNumber(uid, user as Record<string, unknown>) },
    'identityNumber',
    'Ödeme için doğrulanmış kimlik bilgisi gereklidir.',
  );
  const phone = required(user, 'phoneNumber', 'Ödeme için doğrulanmış telefon gereklidir.');
  const email = required(user, 'email', 'Ödeme için doğrulanmış e-posta gereklidir.');
  const address = required(user, 'verifiedAddress', 'Ödeme için doğrulanmış fatura adresi gereklidir.');
  const city = required(user, 'city', 'Ödeme için şehir bilgisi gereklidir.');

  const now = admin.firestore.FieldValue.serverTimestamp();
  const conversationId = `conv_${paymentId}`;
  const basketId = `basket_${paymentId}`;
  await paymentRef.set(
    {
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
    },
    { merge: true },
  );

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
    buyer: {
      id: uid,
      name,
      surname,
      gsmNumber: phone,
      email,
      identityNumber,
      registrationAddress: address,
      ip: resolveClientIp(request.rawRequest),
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
        price: minorToMoney(grossMinor),
        subMerchantKey,
        subMerchantPrice: minorToMoney(providerMinor),
      },
    ],
  });
  if (result.status !== 'success' || !result.token || !result.paymentPageUrl) {
    await paymentRef.update({ state: 'failed', updatedAt: now });
    throw new HttpsError('failed-precondition', 'Ödeme sayfası başlatılamadı. Lütfen tekrar deneyin.');
  }
  const checkoutExpiresAt = admin.firestore.Timestamp.fromMillis(
    Date.now() + Number(result.tokenExpireTime ?? 1800) * 1000,
  );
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

export const createChangeOrderCheckoutSession = onCall(
  { secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY], enforceAppCheck: true },
  createChangeOrderCheckoutSessionHandler,
);
