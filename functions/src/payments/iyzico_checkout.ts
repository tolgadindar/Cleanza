import * as admin from 'firebase-admin';
import { CallableRequest, onCall, HttpsError } from 'firebase-functions/v2/https';
import { assertIyzicoConfigured, readIyzicoConfig } from './iyzico_config';
import { createIyzicoClient, initializeCheckoutForm } from './iyzico_client';
import {
  calculateCleanzaPricing,
  pricingFieldsForFirestore,
  readProviderAmountFromOffer,
  roundMoney,
  type CleanzaPricingResult,
} from '../pricing/cleanza_pricing';
import { readFinanceConfig } from '../pricing/finance_config';
import {
  db,
  paymentResponsePayload,
  resolveClientIp,
  type PaymentPurpose,
} from './payment_helpers';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const Iyzipay = require('iyzipay');

type CheckoutRequest = {
  jobId?: string;
  amount?: number;
  providerId?: string;
  offerId?: string;
  purpose?: PaymentPurpose;
};

function splitName(fullName: string | undefined): { name: string; surname: string } {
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

async function resolveAuthoritativeCheckoutAmount(params: {
  purpose?: PaymentPurpose;
  offerId?: string;
  clientAmount: number;
}): Promise<{
  chargeAmount: number;
  providerAmount?: number;
  pricing?: CleanzaPricingResult;
  priceMismatchRejected: boolean;
}> {
  if (params.purpose !== 'offer_accept' || !params.offerId) {
    return {
      chargeAmount: roundMoney(params.clientAmount),
      priceMismatchRejected: false,
    };
  }

  const offerDoc = await db().collection('offers').doc(params.offerId).get();
  if (!offerDoc.exists) {
    throw new HttpsError('not-found', 'Teklif bulunamadı.');
  }

  const offer = offerDoc.data() ?? {};
  const providerAmount = readProviderAmountFromOffer(offer);
  if (providerAmount <= 0) {
    throw new HttpsError('failed-precondition', 'Teklif tutarı geçersiz.');
  }

  const financeConfig = await readFinanceConfig();
  const pricing = calculateCleanzaPricing(providerAmount, financeConfig);
  const clientAmount = roundMoney(params.clientAmount);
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

export async function createIyzicoCheckoutSessionHandler(
  request: CallableRequest<CheckoutRequest>,
) {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  }

  const { jobId, amount, providerId, offerId, purpose } = request.data ?? {};
  if (!jobId || amount == null) {
    throw new HttpsError('invalid-argument', 'jobId ve amount zorunludur.');
  }

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new HttpsError('invalid-argument', 'Geçersiz ödeme tutarı.');
  }

  const config = readIyzicoConfig();
  assertIyzicoConfigured(config);

  const uid = request.auth.uid;
  const jobDoc = await db().collection('jobs').doc(jobId).get();
  if (!jobDoc.exists) {
    throw new HttpsError('not-found', 'İş bulunamadı.');
  }

  const job = jobDoc.data() ?? {};
  const customerId = (job.customerId as string | undefined) ?? (job.userId as string | undefined);
  if (customerId !== uid) {
    throw new HttpsError('permission-denied', 'Bu iş için ödeme başlatamazsınız.');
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
    clientAmount: roundMoney(numericAmount),
    providerAmount: resolved.providerAmount ?? null,
    providerId: providerId ?? null,
    purpose: purpose ?? null,
    priceMismatchRejected: resolved.priceMismatchRejected,
  });

  const userDoc = await db().collection('users').doc(uid).get();
  const user = userDoc.data() ?? {};
  const { name, surname } = splitName(
    (user.displayName as string | undefined) ??
      (user.fullName as string | undefined) ??
      request.auth.token.name,
  );

  const paymentRef = db().collection('payments').doc();
  const paymentId = paymentRef.id;
  const conversationId = paymentId;
  const now = admin.firestore.FieldValue.serverTimestamp();
  const formattedAmount = chargeAmount.toFixed(2);
  const clientIp = resolveClientIp(request.rawRequest);

  const paymentDraft: Record<string, unknown> = {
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
    Object.assign(paymentDraft, pricingFieldsForFirestore(resolved.pricing));
  }
  if (resolved.priceMismatchRejected) {
    paymentDraft.priceMismatchRejected = true;
  }

  await paymentRef.set(paymentDraft);

  try {
    const iyzipay = createIyzicoClient(config);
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
        gsmNumber: (user.phoneNumber as string | undefined) ?? '+905555555555',
        email:
          (user.email as string | undefined) ??
          request.auth.token.email ??
          'musteri@cleanza.app',
        identityNumber: '11111111111',
        lastLoginDate: '2023-01-01 12:00:00',
        registrationDate: '2023-01-01 12:00:00',
        registrationAddress: (job.publicLocationText as string | undefined) ?? 'Turkiye',
        ip: clientIp,
        city: (job.city as string | undefined) ?? 'Istanbul',
        country: 'Turkey',
        zipCode: '34000',
      },
      shippingAddress: {
        contactName: `${name} ${surname}`.trim(),
        city: (job.city as string | undefined) ?? 'Istanbul',
        country: 'Turkey',
        address: (job.publicLocationText as string | undefined) ?? 'Turkiye',
        zipCode: '34000',
      },
      billingAddress: {
        contactName: `${name} ${surname}`.trim(),
        city: (job.city as string | undefined) ?? 'Istanbul',
        country: 'Turkey',
        address: (job.publicLocationText as string | undefined) ?? 'Turkiye',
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

    const result = await initializeCheckoutForm(iyzipay, requestBody);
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
      throw new HttpsError(
        'internal',
        'Ödeme işlemi başlatılamadı. Lütfen daha sonra tekrar deneyin.',
      );
    }

    const paymentPageUrl =
      result.paymentPageUrl ??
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
    return paymentResponsePayload(paymentId, saved);
  } catch (error) {
    console.error('IYZICO_SANDBOX_CHECKOUT_FAILED', {
      paymentId,
      jobId,
      error,
    });
    await paymentRef.set(
      {
        ...paymentDraft,
        status: 'failed',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    if (error instanceof HttpsError) {
      throw error;
    }

    throw new HttpsError(
      'internal',
      'Ödeme işlemi başlatılamadı. Lütfen daha sonra tekrar deneyin.',
    );
  }
}

export const createIyzicoCheckoutSession = onCall(createIyzicoCheckoutSessionHandler);
