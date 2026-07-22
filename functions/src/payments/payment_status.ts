import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import * as admin from 'firebase-admin';

type StatusRequest = { paymentId?: string; paymentIntentId?: string };

function view(id: string, payment: FirebaseFirestore.DocumentData) {
  return {
    paymentId: id,
    paymentIntentId: id,
    jobId: payment.jobId,
    state: payment.state ?? 'awaiting_customer_payment',
    status: payment.state ?? 'awaiting_customer_payment',
    currency: payment.currency ?? 'TRY',
    grossMinor: payment.grossMinor,
    environment: payment.environment ?? 'sandbox',
    checkoutExpiresAt: payment.checkoutExpiresAt ?? null,
    paidAt: payment.verifiedAt ?? null,
  };
}

export async function retrieveIyzicoPaymentStatusHandler(request: CallableRequest<StatusRequest>) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const id = String(request.data?.paymentIntentId ?? request.data?.paymentId ?? '').trim();
  if (!id) throw new HttpsError('invalid-argument', 'Ödeme kaydı zorunludur.');
  const snap = await admin.firestore().collection('payments').doc(id).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Ödeme kaydı bulunamadı.');
  const payment = snap.data() ?? {};
  if (![payment.customerId, payment.providerId].includes(request.auth.uid)) {
    throw new HttpsError('permission-denied', 'Bu ödeme kaydına erişemezsiniz.');
  }
  return view(id, payment);
}

export const retrieveIyzicoPaymentStatus = onCall(
  { enforceAppCheck: true },
  retrieveIyzicoPaymentStatusHandler,
);
export { retrieveIyzicoPaymentStatusHandler as getPaymentStatusHandler };
