import * as admin from 'firebase-admin';
import { onRequest } from 'firebase-functions/v2/https';
import { assertIyzicoConfigured, IYZICO_API_KEY, IYZICO_SECRET_KEY, readIyzicoConfig } from './iyzico_config';
import { createIyzicoClient } from './iyzico_client';
import { applyPaidJobSideEffects, linkVerifiedPaymentToJob, verifyCheckoutToken } from './payment_helpers';
import { mapVerifiedState, validateRetrievedPayment } from './phase12_domain';

const db = () => admin.firestore();

function tokenFrom(req: any): string {
  return typeof req.body?.token === 'string' ? req.body.token.trim() : '';
}

function page(ok: boolean): string {
  return `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body><h1>${ok ? 'Ödeme doğrulandı' : 'Ödeme doğrulanamadı'}</h1><p>Cleanza uygulamasına dönebilirsiniz.</p></body></html>`;
}

export async function verifyIyzicoCallbackHandler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).send('Method Not Allowed');
  const token = tokenFrom(req);
  if (!token || token.length > 256) return res.status(400).send(page(false));
  try {
    const privateQuery = await db().collection('paymentPrivate').where('iyzicoToken', '==', token).limit(2).get();
    if (privateQuery.size !== 1) return res.status(400).send(page(false));
    const secretDoc = privateQuery.docs[0];
    const secret = secretDoc.data();
    const paymentId = String(secret.paymentIntentId ?? secretDoc.id);
    const intentRef = db().collection('payments').doc(paymentId);
    const intentSnap = await intentRef.get();
    if (!intentSnap.exists) return res.status(400).send(page(false));
    const intent = intentSnap.data() ?? {};
    if (intent.state === 'paid_held' || intent.state === 'provider_release_approved') {
      await db().collection('paymentAuditEvents').add({ paymentIntentId: paymentId, eventType: 'callback_replay_ignored', environment: 'sandbox', createdAt: admin.firestore.FieldValue.serverTimestamp() });
      if (intent.state === 'paid_held') {
        await linkVerifiedPaymentToJob({ jobId: String(intent.jobId), paymentIntentId: paymentId, paymentState: 'paid_held' });
      }
      return res.status(200).send(page(true));
    }
    const config = readIyzicoConfig();
    assertIyzicoConfigured(config);
    const result = await verifyCheckoutToken({ client: createIyzicoClient(config), token, conversationId: String(secret.conversationId) });
    const sanitized = validateRetrievedPayment(intent, secret, result);
    const state = mapVerifiedState(result);
    const now = admin.firestore.FieldValue.serverTimestamp();
    await intentRef.update({
      state,
      iyzicoPaymentId: sanitized.iyzicoPaymentId,
      paymentTransactionId: sanitized.paymentTransactionId,
      fraudStatus: sanitized.fraudStatus,
      transactionStatus: sanitized.transactionStatus,
      safeCardMetadata: { cardType: sanitized.cardType, cardAssociation: sanitized.cardAssociation, lastFourDigits: sanitized.lastFourDigits },
      verifiedAt: now,
      updatedAt: now,
    });
    await secretDoc.ref.update({ tokenConsumedAt: now, updatedAt: now });
    await db().collection('paymentAuditEvents').add({ paymentIntentId: paymentId, eventType: state === 'paid_held' ? 'payment_verified' : state === 'fraud_review' ? 'fraud_review' : 'payment_failed', environment: 'sandbox', createdAt: now });
    if (state === 'paid_held') {
      await applyPaidJobSideEffects({ jobId: String(intent.jobId), providerId: String(intent.providerId), offerId: String(intent.offerId), purpose: 'offer_accept', providerAmount: Number(intent.providerAmountMinor) / 100 });
      await linkVerifiedPaymentToJob({ jobId: String(intent.jobId), paymentIntentId: paymentId, paymentState: 'paid_held' });
    }
    return res.status(200).send(page(state === 'paid_held'));
  } catch (error) {
    console.error('IYZICO_CALLBACK_REJECTED', { correlationId: req.get?.('x-cloud-trace-context') ?? null, errorType: error instanceof Error ? error.name : 'unknown' });
    return res.status(400).send(page(false));
  }
}

export const iyzicoPaymentCallback = onRequest(
  { cors: false, invoker: 'public', secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY] },
  verifyIyzicoCallbackHandler,
);
