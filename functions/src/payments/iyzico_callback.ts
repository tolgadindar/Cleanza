import * as admin from 'firebase-admin';
import { onRequest } from 'firebase-functions/v2/https';
import { assertIyzicoConfigured, assertIyzicoEnvironmentForRecord, IYZICO_API_KEY, IYZICO_SECRET_KEY, readIyzicoConfig } from './iyzico_config';
import { createIyzicoClient } from './iyzico_client';
import { applyPaidJobSideEffects, linkVerifiedPaymentToJob, verifyCheckoutToken } from './payment_helpers';
import { mapVerifiedState, validateRetrievedPayment } from './phase12_domain';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import { notifyPaymentReceived } from '../notifications/notification_triggers_helpers';
import { applyChangeOrderPaymentSideEffects } from '../marketplace/phase10_closure';

const db = () => admin.firestore();

function tokenFrom(req: any): string {
  return typeof req.body?.token === 'string' ? req.body.token.trim() : '';
}

function page(ok: boolean): string {
  const back = 'https://www.cleanza.com.tr/';
  const title = ok ? 'Ödeme doğrulandı' : 'Ödeme doğrulanamadı';
  const note = ok ?
    'Ödemeniz güvenli havuza alındı. Cleanza uygulamasına yönlendiriliyorsunuz.' :
    'Ödeme tamamlanamadı. Cleanza uygulamasına dönüp tekrar deneyebilirsiniz.';
  return `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="4;url=${back}"><body style="font-family:sans-serif;text-align:center;padding:48px 24px"><h1>${title}</h1><p>${note}</p><p><a href="${back}" style="display:inline-block;padding:14px 28px;background:#f59e0b;color:#1f2a1f;border-radius:10px;text-decoration:none;font-weight:700">Cleanza'ya dön</a></p></body></html>`;
}

export type SettleResult = { ok: boolean; reason: string; state?: string; paymentId?: string };

/**
 * Verifies an iyzico checkout token with iyzico and settles the payment
 * (payment state, job side effects, notifications). Idempotent: the iyzico
 * callback and the staff "re-verify" action both go through here, so a payment
 * whose callback never arrived (or failed half-way) can be completed later
 * without double-applying anything.
 */
export async function settleIyzicoCheckoutByToken(token: string): Promise<SettleResult> {
  const privateQuery = await db().collection('paymentPrivate').where('iyzicoToken', '==', token).limit(2).get();
  if (privateQuery.size !== 1) return { ok: false, reason: `token_matches_${privateQuery.size}` };
  const secretDoc = privateQuery.docs[0];
  const secret = secretDoc.data();
  const paymentId = String(secret.paymentIntentId ?? secretDoc.id);
  const intentRef = db().collection('payments').doc(paymentId);
  const intentSnap = await intentRef.get();
  if (!intentSnap.exists) return { ok: false, reason: 'payment_missing', paymentId };
  const intent = intentSnap.data() ?? {};
  const config = readIyzicoConfig();
  assertIyzicoConfigured(config);
  const paymentEnvironment = assertIyzicoEnvironmentForRecord(
    config,
    intent.isTestData === true,
    intent.environment,
  );

  const applyJobSideEffects = async () => {
    if (intent.paymentType === 'change_order') {
      await applyChangeOrderPaymentSideEffects({
        changeOrderId: String(intent.changeOrderId),
        jobId: String(intent.jobId),
      });
      return;
    }
    // applyPaidJobSideEffects is a no-op once the job is already paid, so this
    // also repairs a payment that was verified but whose job update failed.
    await applyPaidJobSideEffects({ jobId: String(intent.jobId), providerId: String(intent.providerId), offerId: String(intent.offerId), purpose: 'offer_accept', providerAmount: Number(intent.providerAmountMinor) / 100, amount: Number(intent.grossMinor) / 100 });
    await linkVerifiedPaymentToJob({ jobId: String(intent.jobId), paymentIntentId: paymentId, paymentState: 'paid_held' });
  };
  const notifyPaid = async () => {
    const paidJob = (await db().collection('jobs').doc(String(intent.jobId)).get()).data() ?? {};
    await notifyPaymentReceived({
      paymentId,
      jobId: String(intent.jobId),
      customerId: String(intent.customerId ?? ''),
      providerId: String(intent.providerId ?? ''),
      grossAmount: Number(intent.grossMinor) / 100,
      jobTitle: String(paidJob.title ?? ''),
    });
  };

  if (intent.state === 'paid_held' || intent.state === 'provider_release_approved') {
    await db().collection('paymentAuditEvents').add({ paymentIntentId: paymentId, eventType: 'callback_replay_ignored', environment: paymentEnvironment, createdAt: admin.firestore.FieldValue.serverTimestamp() });
    if (intent.state === 'paid_held') {
      await applyJobSideEffects();
      await notifyPaid();
    }
    return { ok: true, reason: 'already_settled', state: String(intent.state), paymentId };
  }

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
  await db().collection('paymentAuditEvents').add({ paymentIntentId: paymentId, eventType: state === 'paid_held' ? 'payment_verified' : state === 'fraud_review' ? 'fraud_review' : 'payment_failed', environment: paymentEnvironment, createdAt: now });
  if (state === 'paid_held') {
    await applyJobSideEffects();
    await notifyPaid();
  }
  return { ok: state === 'paid_held', reason: state === 'paid_held' ? 'settled' : `state_${state}`, state, paymentId };
}

export async function verifyIyzicoCallbackHandler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).send('Method Not Allowed');
  const token = tokenFrom(req);
  if (!token || token.length > 256) return res.status(400).send(page(false));
  try {
    const outcome = await settleIyzicoCheckoutByToken(token);
    console.log('IYZICO_CALLBACK_SETTLED', { ok: outcome.ok, reason: outcome.reason, state: outcome.state ?? null, paymentId: outcome.paymentId ?? null });
    return res.status(outcome.ok ? 200 : 400).send(page(outcome.ok));
  } catch (error) {
    console.error('IYZICO_CALLBACK_REJECTED', { correlationId: req.get?.('x-cloud-trace-context') ?? null, errorType: error instanceof Error ? error.name : 'unknown', message: error instanceof Error ? error.message : String(error) });
    return res.status(400).send(page(false));
  }
}

export const iyzicoPaymentCallback = onRequest(
  { cors: false, invoker: 'public', secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY, ...NOTIFICATION_CHANNEL_SECRETS] },
  verifyIyzicoCallbackHandler,
);
