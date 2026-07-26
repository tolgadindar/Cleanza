import * as admin from 'firebase-admin';
import type { IyzicoClient } from './iyzico_client';
import { retrieveCheckoutForm } from './iyzico_client';
import { resolvePaymentJobLinkage } from './phase12_domain';

export const db = () => admin.firestore();

export type PaymentPurpose =
  | 'offer_accept'
  | 'physical_discovery'
  | 'emergency'
  | 'checkout'
  | string;

export function turkishStatusLabel(status: string | undefined): string {
  switch (status) {
    case 'paid':
      return 'Ödeme başarıyla tamamlandı.';
    case 'failed':
      return 'Ödeme başarısız oldu.';
    case 'cancelled':
      return 'Ödeme iptal edildi.';
    case 'refunded':
      return 'Ödeme iade edildi.';
    case 'pending':
    default:
      return 'Ödeme Bekleniyor';
  }
}

export function resolveClientIp(rawRequest: any): string {
  const forwarded = rawRequest?.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return rawRequest?.ip ?? '85.34.78.112';
}

export async function findPaymentByIyzicoToken(token: string) {
  const snap = await db()
    .collection('payments')
    .where('iyzicoToken', '==', token)
    .limit(1)
    .get();
  if (snap.empty) return null;
  return snap.docs[0];
}

export async function applyPaidJobSideEffects(params: {
  jobId: string;
  providerId?: string;
  offerId?: string;
  purpose?: PaymentPurpose;
  amount?: number;
  providerAmount?: number;
}) {
  const { jobId, providerId, offerId, purpose, amount, providerAmount } = params;

  const jobDoc = await db().collection('jobs').doc(jobId).get();
  const job = jobDoc.data();
  if (
    job?.isPaid === true ||
    job?.paymentStatus === 'odemeAlindi' ||
    job?.paymentStatus === 'paid'
  ) {
    return;
  }

  if (purpose === 'offer_accept' && providerId) {
    await acceptOfferAfterPayment({
      jobId,
      providerId,
      offerId,
      agreedPrice: providerAmount,
    });
    return;
  }

  await markJobPaid(jobId, providerId);
}

async function acceptOfferAfterPayment(params: {
  jobId: string;
  providerId: string;
  offerId?: string;
  agreedPrice?: number;
}) {
  const { jobId, providerId, offerId, agreedPrice } = params;
  const batch = db().batch();

  let resolvedOfferId = offerId;
  let resolvedPrice = agreedPrice;

  if (!resolvedOfferId) {
    const offerSnap = await db()
      .collection('offers')
      .where('jobId', '==', jobId)
      .where('providerId', '==', providerId)
      .where('status', '==', 'pending')
      .limit(1)
      .get();
    if (!offerSnap.empty) {
      resolvedOfferId = offerSnap.docs[0].id;
      const offerPrice = Number(
        offerSnap.docs[0].data()?.providerAmount ??
          offerSnap.docs[0].data()?.price ??
          0,
      );
      if (resolvedPrice == null && offerPrice > 0) {
        resolvedPrice = offerPrice;
      }
    }
  }

  if (resolvedOfferId) {
    const offersSnap = await db()
      .collection('offers')
      .where('jobId', '==', jobId)
      .get();

    for (const doc of offersSnap.docs) {
      batch.update(doc.ref, {
        status: doc.id === resolvedOfferId ? 'accepted' : 'rejected',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }
  }

  const jobUpdate: Record<string, unknown> = {
    providerId,
    paymentStatus: 'odemeAlindi',
    isPaid: true,
    paidAt: admin.firestore.FieldValue.serverTimestamp(),
    paymentStage: 'inProgress',
    addressLocked: false,
    fullAddressHidden: false,
    addressHiddenUntilPayment: false,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    lastStatusAt: admin.firestore.FieldValue.serverTimestamp(),
  };

  if (resolvedOfferId) {
    jobUpdate.acceptedProviderId = providerId;
    jobUpdate.acceptedOfferId = resolvedOfferId;
    jobUpdate.offerStatus = 'offerAccepted';
    jobUpdate.status = 'payment_received';
  }

  if (resolvedPrice != null && resolvedPrice > 0) {
    jobUpdate.agreedPrice = resolvedPrice;
  }

  batch.update(db().collection('jobs').doc(jobId), jobUpdate);
  await batch.commit();
}

export async function linkVerifiedPaymentToJob(params: {
  jobId: string;
  paymentIntentId: string;
  paymentState: string;
}): Promise<void> {
  const jobRef = db().collection('jobs').doc(params.jobId);
  await db().runTransaction(async (transaction) => {
    const snap = await transaction.get(jobRef);
    if (!snap.exists) return;
    const decision = resolvePaymentJobLinkage(snap.data() ?? {}, {
      paymentIntentId: params.paymentIntentId,
      paymentState: params.paymentState,
    });
    if (decision === 'noop') return;

    transaction.set(
      jobRef,
      {
        paymentProvider: 'iyzico',
        paymentIntentId: params.paymentIntentId,
        paymentState: params.paymentState,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });
}

export async function markJobPaid(jobId: string, providerId?: string) {
  const update: Record<string, unknown> = {
    paymentStatus: 'odemeAlindi',
    isPaid: true,
    paidAt: admin.firestore.FieldValue.serverTimestamp(),
    paymentStage: 'inProgress',
    addressLocked: false,
    fullAddressHidden: false,
    addressHiddenUntilPayment: false,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    lastStatusAt: admin.firestore.FieldValue.serverTimestamp(),
  };

  if (providerId) {
    update.providerId = providerId;
  }

  await db().collection('jobs').doc(jobId).update(update);
}

export async function verifyCheckoutToken(params: {
  client: IyzicoClient;
  token: string;
  conversationId: string;
}) {
  const Iyzipay = require('iyzipay');
  return retrieveCheckoutForm(params.client, {
    locale: Iyzipay.LOCALE.TR,
    conversationId: params.conversationId,
    token: params.token,
  });
}

export function paymentResponsePayload(
  paymentId: string,
  data: FirebaseFirestore.DocumentData,
) {
  return {
    paymentId,
    id: paymentId,
    userId: data.userId,
    customerId: data.customerId,
    jobId: data.jobId,
    providerId: data.providerId ?? null,
    amount: data.amount,
    currency: data.currency ?? 'TRY',
    provider: data.provider ?? 'iyzico',
    status: data.status ?? 'pending',
    statusLabel: turkishStatusLabel(data.status),
    iyzicoToken: data.iyzicoToken ?? null,
    iyzicoPaymentId: data.iyzicoPaymentId ?? null,
    iyzicoConversationId: data.iyzicoConversationId ?? null,
    paymentPageUrl: data.paymentPageUrl ?? null,
    paidAt: data.paidAt ?? null,
    source: data.source ?? 'customer_app',
  };
}
