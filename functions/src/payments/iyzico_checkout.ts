import { onCall, HttpsError } from 'firebase-functions/v2/https';

/**
 * iyzico configuration loader.
 * TODO(phase-4): Read from Firebase Secret Manager / environment only.
 */
export function readIyzicoConfig() {
  return {
    apiKey: process.env.IYZICO_API_KEY ?? '',
    secretKey: process.env.IYZICO_SECRET_KEY ?? '',
    baseUrl: process.env.IYZICO_BASE_URL ?? 'https://sandbox-api.iyzipay.com',
  };
}

/**
 * Creates an iyzico checkout session and persists `payments/{paymentId}`.
 * TODO(phase-4): Implement checkoutFormInitialize + Firestore write.
 */
export async function createIyzicoCheckoutSessionHandler(request: any) {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  }

  const { jobId, amount, providerId } = request.data ?? {};
  if (!jobId || amount == null) {
    throw new HttpsError('invalid-argument', 'jobId ve amount zorunludur.');
  }

  const config = readIyzicoConfig();
  if (!config.apiKey || !config.secretKey) {
    console.log('IYZICO_CHECKOUT_CREATE_PLACEHOLDER', {
      uid: request.auth.uid,
      jobId,
      amount,
      providerId: providerId ?? null,
    });
    throw new HttpsError(
      'failed-precondition',
      'Ödeme servisi henüz yapılandırılmadı.',
    );
  }

  // TODO(phase-4): Build signed iyzico request server-side and return paymentPageUrl.
  throw new HttpsError(
    'failed-precondition',
    'Ödeme servisi henüz yapılandırılmadı.',
  );
}

export const createIyzicoCheckoutSession = onCall(createIyzicoCheckoutSessionHandler);
