import * as admin from 'firebase-admin';
import { onRequest } from 'firebase-functions/v2/https';
import { assertIyzicoConfigured, assertIyzicoEnvironmentForRecord, IYZICO_API_KEY, IYZICO_SECRET_KEY, readIyzicoConfig } from './iyzico_config';
import { createIyzicoClient } from './iyzico_client';
import { applyPaidJobSideEffects, linkVerifiedPaymentToJob, verifyCheckoutToken } from './payment_helpers';
import { mapVerifiedState, validateRetrievedPayment } from './phase12_domain';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import { notifyLatePaymentRefund, notifyPaymentReceived } from '../notifications/notification_triggers_helpers';
import { applyChangeOrderPaymentSideEffects } from '../marketplace/phase10_closure';
import { isProductInstallJob } from '../marketplace/product_order_core';
import { markProductOrderPaid } from '../marketplace/product_orders';
import { afterProductCheckout } from '../marketplace/product_checkout_return';
import { systemRefundIyzicoPayment } from './iyzico_reversal';
import { isLatePaymentForCancelledJob } from '../marketplace/job_cancelled_statuses';
import { TRACK_PAGE } from '../marketplace/customer_request_link_core';

const db = () => admin.firestore();

function tokenFrom(req: any): string {
  return typeof req.body?.token === 'string' ? req.body.token.trim() : '';
}

/**
 * Opens the customer's jobs in the web app, where a web payer is still signed
 * in; the main site has no session. No automatic redirect: someone who paid
 * from the phone app has no session in this browser and goes back to the app.
 */
export function paymentReturnPage(ok: boolean, reason?: string): string {
  const title = ok ? 'Ödeme doğrulandı' : 'Ödeme doğrulanamadı';
  const note = ok ?
    'Ödemeniz güvenli havuza alındı.' :
    reason === LATE_PAYMENT_REFUNDED ?
      'Bu talep iptal edildiği için ödemeniz iade edildi. Tutarın kartınıza yansıma süresi bankanıza bağlıdır.' :
      reason === LATE_PAYMENT_REFUND_FAILED || reason === REFUND_IN_PROGRESS ?
        'Bu talep iptal edilmişti. Ödemenizin iadesini ekibimiz yapacak, yeniden ödeme yapmayın.' :
        'Ödeme tamamlanamadı. Talebinizi açıp yeniden deneyebilirsiniz.';
  return `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font-family:sans-serif;text-align:center;padding:48px 24px"><h1>${title}</h1><p>${note}</p><p><a href="${TRACK_PAGE}" style="display:inline-block;padding:14px 28px;background:#f59e0b;color:#1f2a1f;border-radius:10px;text-decoration:none;font-weight:700">Talebimi aç</a></p><p>Uygulamadan ödediyseniz bu sayfayı kapatıp uygulamaya dönün.</p></body></html>`;
}

const LATE_PAYMENT_REFUNDED = 'cancelled_job_refunded';
const LATE_PAYMENT_REFUND_FAILED = 'cancelled_job_refund_failed';
const REFUND_IN_PROGRESS = 'refund_in_progress';

export type SettleResult = { ok: boolean; reason: string; state?: string; paymentId?: string; jobId?: string };

/**
 * The answer for a payment that has moved past `paid_held` (refunded, or on its
 * way to the usta). iyzico keeps reporting such a checkout as SUCCESS, so asking
 * again would write `paid_held` over the refund or the payout. Null = still open.
 */
export function settledPaymentOutcome(state: unknown): { ok: boolean; reason: string } | null {
  switch (String(state ?? '')) {
    case 'cancelled':
    case 'refunded':
      return { ok: false, reason: LATE_PAYMENT_REFUNDED };
    case 'refund_pending':
      return { ok: false, reason: REFUND_IN_PROGRESS };
    case 'release_pending':
    case 'release_failed':
    case 'provider_release_approved':
      return { ok: true, reason: 'already_settled' };
    default:
      return null;
  }
}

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

  // Ürün + montaj siparişi: kendi "ödendi" geçişi (satıcıya 24 saat onay
  // süresi). İptal edilmiş siparişe geç gelen ödeme tam iade edilir ve iş
  // yeniden açılmaz. true = bildirim gönderildi / gönderilmemeli.
  const applyProductOrderPaid = async (): Promise<boolean> => {
    const jobSnap = await db().collection('jobs').doc(String(intent.jobId)).get();
    if (!isProductInstallJob(jobSnap.data() ?? {})) return false;
    const outcome = await markProductOrderPaid({ jobId: String(intent.jobId), mock: false });
    if (outcome === 'cancelled') {
      await systemRefundIyzicoPayment(paymentId, 'late_payment_for_cancelled_product_order').catch((error) =>
        console.error('PRODUCT_ORDER_LATE_PAYMENT_REFUND_FAILED', { paymentId, message: error instanceof Error ? error.message : String(error) }),
      );
      return true;
    }
    await linkVerifiedPaymentToJob({ jobId: String(intent.jobId), paymentIntentId: paymentId, paymentState: 'paid_held' });
    return true;
  };

  const applyJobSideEffects = async () => {
    if (intent.paymentType !== 'change_order' && (await applyProductOrderPaid())) return true;
    if (intent.paymentType === 'change_order') {
      await applyChangeOrderPaymentSideEffects({
        changeOrderId: String(intent.changeOrderId),
        jobId: String(intent.jobId),
      });
      return false;
    }
    // applyPaidJobSideEffects is a no-op once the job is already paid, so this
    // also repairs a payment that was verified but whose job update failed.
    await applyPaidJobSideEffects({ jobId: String(intent.jobId), providerId: String(intent.providerId), offerId: String(intent.offerId), purpose: 'offer_accept', providerAmount: Number(intent.providerAmountMinor) / 100, amount: Number(intent.grossMinor) / 100 });
    await linkVerifiedPaymentToJob({ jobId: String(intent.jobId), paymentIntentId: paymentId, paymentState: 'paid_held' });
    return false;
  };
  // The customer cancelled while the iyzico page was still open: the money goes
  // back in full and the cancelled job stays cancelled.
  const refundIfJobCancelled = async (): Promise<SettleResult | null> => {
    if (intent.paymentType === 'change_order') return null;
    const jobId = String(intent.jobId);
    const job = (await db().collection('jobs').doc(jobId).get()).data();
    if (!isLatePaymentForCancelledJob(job) || isProductInstallJob(job ?? {})) return null;
    const refunded = await systemRefundIyzicoPayment(paymentId, 'late_payment_for_cancelled_job')
      .then((result) => result.ok)
      .catch((error) => {
        console.error('LATE_PAYMENT_REFUND_FAILED', { paymentId, message: error instanceof Error ? error.message : String(error) });
        return false;
      });
    await notifyLatePaymentRefund({ paymentId, jobId, customerId: String(intent.customerId ?? ''), refunded })
      .catch((error) => console.error('LATE_PAYMENT_NOTIFY_FAILED', { paymentId, message: error instanceof Error ? error.message : String(error) }));
    return {
      ok: false,
      reason: refunded ? LATE_PAYMENT_REFUNDED : LATE_PAYMENT_REFUND_FAILED,
      state: refunded ? 'refunded' : 'paid_held',
      paymentId,
      jobId,
    };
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

  const settled = settledPaymentOutcome(intent.state);
  if (settled || intent.state === 'paid_held') {
    await db().collection('paymentAuditEvents').add({ paymentIntentId: paymentId, eventType: 'callback_replay_ignored', environment: paymentEnvironment, createdAt: admin.firestore.FieldValue.serverTimestamp() });
    if (settled) return { ...settled, state: String(intent.state), paymentId, jobId: String(intent.jobId) };
    const late = await refundIfJobCancelled();
    if (late) return late;
    if (!(await applyJobSideEffects())) await notifyPaid();
    return { ok: true, reason: 'already_settled', state: String(intent.state), paymentId, jobId: String(intent.jobId) };
  }

  const result = await verifyCheckoutToken({ client: createIyzicoClient(config), token, conversationId: String(secret.conversationId) });
  const sanitized = validateRetrievedPayment(intent, secret, result);
  const state = mapVerifiedState(result);
  const now = admin.firestore.FieldValue.serverTimestamp();
  const verified = {
    state,
    iyzicoPaymentId: sanitized.iyzicoPaymentId,
    paymentTransactionId: sanitized.paymentTransactionId,
    fraudStatus: sanitized.fraudStatus,
    transactionStatus: sanitized.transactionStatus,
    safeCardMetadata: { cardType: sanitized.cardType, cardAssociation: sanitized.cardAssociation, lastFourDigits: sanitized.lastFourDigits },
    verifiedAt: now,
    updatedAt: now,
  };
  // Two calls can ask iyzico at the same time: the slower one must not write
  // over a refund or payout the faster one has already made.
  const movedOn = await db().runTransaction(async (tx) => {
    const current = (await tx.get(intentRef)).data()?.state;
    const outcome = settledPaymentOutcome(current);
    if (outcome) return { ...outcome, state: String(current) };
    tx.update(intentRef, verified);
    return null;
  });
  if (movedOn) return { ...movedOn, paymentId, jobId: String(intent.jobId) };
  await secretDoc.ref.update({ tokenConsumedAt: now, updatedAt: now });
  await db().collection('paymentAuditEvents').add({ paymentIntentId: paymentId, eventType: state === 'paid_held' ? 'payment_verified' : state === 'fraud_review' ? 'fraud_review' : 'payment_failed', environment: paymentEnvironment, createdAt: now });
  if (state === 'paid_held') {
    const late = await refundIfJobCancelled();
    if (late) return late;
    if (!(await applyJobSideEffects())) await notifyPaid();
  }
  return { ok: state === 'paid_held', reason: state === 'paid_held' ? 'settled' : `state_${state}`, state, paymentId, jobId: String(intent.jobId) };
}

export async function verifyIyzicoCallbackHandler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).send('Method Not Allowed');
  const token = tokenFrom(req);
  if (!token || token.length > 256) return res.status(400).send(paymentReturnPage(false));
  try {
    const outcome = await settleIyzicoCheckoutByToken(token);
    console.log('IYZICO_CALLBACK_SETTLED', { ok: outcome.ok, reason: outcome.reason, state: outcome.state ?? null, paymentId: outcome.paymentId ?? null });
    const resultPage = await afterProductCheckout(outcome).catch((error) => {
      console.error('PRODUCT_CHECKOUT_RETURN_FAILED', { jobId: outcome.jobId ?? null, message: error instanceof Error ? error.message : String(error) });
      return null;
    });
    if (resultPage) return res.redirect(303, resultPage);
    return res.status(outcome.ok ? 200 : 400).send(paymentReturnPage(outcome.ok, outcome.reason));
  } catch (error) {
    console.error('IYZICO_CALLBACK_REJECTED', { correlationId: req.get?.('x-cloud-trace-context') ?? null, errorType: error instanceof Error ? error.name : 'unknown', message: error instanceof Error ? error.message : String(error) });
    return res.status(400).send(paymentReturnPage(false));
  }
}

export const iyzicoPaymentCallback = onRequest(
  { cors: false, invoker: 'public', secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY, ...NOTIFICATION_CHANNEL_SECRETS] },
  verifyIyzicoCallbackHandler,
);
