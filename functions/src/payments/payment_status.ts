import { CallableRequest, onCall, HttpsError } from 'firebase-functions/v2/https';
import * as admin from 'firebase-admin';
import { assertIyzicoConfigured, readIyzicoConfig } from './iyzico_config';
import { createIyzicoClient } from './iyzico_client';
import {
  applyPaidJobSideEffects,
  db,
  paymentResponsePayload,
  verifyCheckoutToken,
} from './payment_helpers';

type StatusRequest = {
  paymentId?: string;
};

export async function retrieveIyzicoPaymentStatusHandler(
  request: CallableRequest<StatusRequest>,
) {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  }

  const paymentId = request.data?.paymentId?.trim();
  if (!paymentId) {
    throw new HttpsError('invalid-argument', 'paymentId zorunludur.');
  }

  const paymentDoc = await db().collection('payments').doc(paymentId).get();
  if (!paymentDoc.exists) {
    throw new HttpsError('not-found', 'Ödeme kaydı bulunamadı.');
  }

  const payment = paymentDoc.data() ?? {};
  const ownerId =
    (payment.customerId as string | undefined) ??
    (payment.userId as string | undefined);
  if (ownerId !== request.auth.uid) {
    throw new HttpsError('permission-denied', 'Bu ödeme kaydına erişemezsiniz.');
  }

  let status = (payment.status as string | undefined) ?? 'pending';

  if (status === 'pending' && payment.iyzicoToken) {
    try {
      const config = readIyzicoConfig();
      assertIyzicoConfigured(config);
      const client = createIyzicoClient(config);
      const conversationId =
        (payment.iyzicoConversationId as string | undefined) ?? paymentId;
      const result = await verifyCheckoutToken({
        client,
        token: payment.iyzicoToken as string,
        conversationId,
      });

      if (result.status === 'success' && result.paymentStatus === 'SUCCESS') {
        status = 'paid';
        await paymentDoc.ref.update({
          status: 'paid',
          iyzicoPaymentId: result.paymentId ?? null,
          paidAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        await applyPaidJobSideEffects({
          jobId: payment.jobId as string,
          providerId: (payment.providerId as string | undefined) ?? undefined,
          offerId: (payment.offerId as string | undefined) ?? undefined,
          purpose: (payment.purpose as string | undefined) ?? undefined,
          amount: Number(payment.amount ?? 0),
          providerAmount:
            payment.providerAmount != null
              ? Number(payment.providerAmount)
              : undefined,
        });
        console.log('PAYMENT_MARKED_PAID', { paymentId, source: 'status_poll' });
      } else if (
        result.paymentStatus === 'FAILURE' ||
        result.status !== 'success'
      ) {
        status = 'failed';
        await paymentDoc.ref.update({
          status: 'failed',
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        console.log('PAYMENT_MARKED_FAILED', { paymentId, source: 'status_poll' });
      }
    } catch (error) {
      console.log('PAYMENT_STATUS_READ_FAILED', { paymentId, error });
    }
  }

  const latest = (await paymentDoc.ref.get()).data() ?? payment;
  return paymentResponsePayload(paymentId, { ...latest, status });
}

export const retrieveIyzicoPaymentStatus = onCall(
  retrieveIyzicoPaymentStatusHandler,
);

export { retrieveIyzicoPaymentStatusHandler as getPaymentStatusHandler };
