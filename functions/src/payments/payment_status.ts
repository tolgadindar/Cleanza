import { onCall, HttpsError } from 'firebase-functions/v2/https';

/**
 * Reads payment status from Firestore and/or iyzico retrieve API.
 * TODO(phase-4): Implement retrieve + merge with payments/{paymentId}.
 */
export async function retrieveIyzicoPaymentStatusHandler(request: any) {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  }

  const paymentId = request.data?.paymentId as string | undefined;
  if (!paymentId) {
    throw new HttpsError('invalid-argument', 'paymentId zorunludur.');
  }

  console.log('PAYMENT_STATUS_READ_PLACEHOLDER', {
    uid: request.auth.uid,
    paymentId,
  });

  throw new HttpsError(
    'failed-precondition',
    'Ödeme servisi henüz yapılandırılmadı.',
  );
}

export const retrieveIyzicoPaymentStatus = onCall(retrieveIyzicoPaymentStatusHandler);
