import { onRequest } from 'firebase-functions/v2/https';

/**
 * Verifies iyzico callback/webhook payload and updates payment + job documents.
 * TODO(phase-4): Validate signature, call checkoutForm.retrieve, set status=paid server-side.
 */
export async function verifyIyzicoCallbackHandler(req: any, res: any) {
  console.log('IYZICO_CALLBACK_PLACEHOLDER method=%s', req.method);
  res.status(501).json({
    ok: false,
    message: 'Ödeme servisi henüz yapılandırılmadı.',
  });
}

export const iyzicoPaymentCallback = onRequest(verifyIyzicoCallbackHandler);
