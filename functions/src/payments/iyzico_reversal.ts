import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { callIyzico, createIyzicoClient } from './iyzico_client';
import { assertIyzicoConfigured, assertIyzicoEnvironmentForRecord, IYZICO_API_KEY, IYZICO_SECRET_KEY, readIyzicoConfig } from './iyzico_config';
import { assertReversalAllowed, minorToMoney } from './phase12_domain';
import { isCancelledJobStatus } from '../marketplace/job_cancelled_statuses';
import { releaseCustomerActiveFlow } from '../marketplace/customer_active_flow';
import { isOpenCustomerJobStatus } from '../marketplace/customer_open_jobs_policy';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';
import { createNotificationForUser } from '../notifications/notification_engine';
import { assertLiveFinanceOwnership, assertPrivateFinanceIsolation } from './provider_finance_private';

const db = () => admin.firestore();

type ReversalOperation = 'cancel' | 'refund';

/**
 * Shared iyzico cancel/refund execution. Callers decide WHO may reverse
 * (customer callable below, or the system path for product orders); this
 * only re-validates the finance record and talks to iyzico.
 */
async function executeIyzicoReversal(params: {
  id: string;
  ref: FirebaseFirestore.DocumentReference;
  payment: Record<string, unknown>;
  operation: ReversalOperation;
  reason?: string;
}): Promise<{ ok: true; state: string; idempotent: boolean }> {
  const { id, ref, payment, operation } = params;
  const providerId = String(payment.providerId ?? '');
  const finance = await db().collection('providerFinancePrivate').doc(providerId).get();
  if (!finance.exists) throw new HttpsError('failed-precondition', 'Ödeme hesabı bilgileri eksik.');
  if (payment.isTestData === true) {
    assertPrivateFinanceIsolation(finance.data() ?? {}, providerId, String(payment.testRunId ?? ''));
  } else {
    assertLiveFinanceOwnership(finance.data() ?? {}, providerId);
  }
  const config = readIyzicoConfig();
  assertIyzicoConfigured(config);
  const paymentEnvironment = assertIyzicoEnvironmentForRecord(
    config,
    payment.isTestData === true,
    payment.environment,
  );
  const client = createIyzicoClient(config);
  const conversationId = `reverse_${id}_${operation}`;
  const body = operation === 'cancel'
    ? {locale: 'tr', conversationId, paymentId: payment.iyzicoPaymentId}
    : {locale: 'tr', conversationId, paymentTransactionId: payment.paymentTransactionId, price: minorToMoney(Number(payment.grossMinor)), currency: 'TRY'};
  const api = operation === 'cancel' ? client.cancel : client.refund;
  const now = admin.firestore.FieldValue.serverTimestamp();
  if (operation === 'refund') await ref.update({state: 'refund_pending', updatedAt: now});
  try {
    const result: any = await callIyzico(api.create.bind(api), body);
    if (result.status !== 'success') throw new Error('reversal_failed');
    const state = operation === 'cancel' ? 'cancelled' : 'refunded';
    await ref.update({state, reversedAt: now, reversalReason: params.reason ?? null, updatedAt: now});
    await db().collection('paymentAuditEvents').add({paymentIntentId: id, eventType: state, reason: params.reason ?? null, environment: paymentEnvironment, createdAt: now});
    return {ok: true, state, idempotent: false};
  } catch (_) {
    if (operation === 'refund') await ref.update({state: 'paid_held', updatedAt: admin.firestore.FieldValue.serverTimestamp()});
    throw new HttpsError('unavailable', 'İptal veya iade işlemi tamamlanamadı. Lütfen tekrar deneyin.');
  }
}

export async function reverseIyzicoPaymentHandler(request: CallableRequest<{paymentIntentId?: string; operation?: string}>) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const id = String(request.data?.paymentIntentId ?? '').trim();
  const operation = String(request.data?.operation ?? '').trim();
  if (!id || !['cancel', 'refund'].includes(operation)) throw new HttpsError('invalid-argument', 'Geçerli ödeme ve işlem zorunludur.');
  const ref = db().collection('payments').doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Ödeme kaydı bulunamadı.');
  const payment = snap.data() ?? {};
  if (payment.state === 'cancelled' || payment.state === 'refunded') return {ok: true, state: payment.state, idempotent: true};
  assertReversalAllowed(payment.state, payment.customerId === request.auth.uid);
  // Ürün + montaj siparişi: iade yalnız sipariş akışı üzerinden (montaj
  // öncesi iptal / usta reddi / 24 saat). Doğrudan çağrı montajdan sonra da
  // iade almaya izin verirdi.
  const jobId = String(payment.jobId ?? '').trim();
  if (jobId) {
    const job = (await db().collection('jobs').doc(jobId).get()).data() ?? {};
    if (String(job.jobKind ?? '') === 'product_install') {
      throw new HttpsError('failed-precondition', 'Ürün siparişi iadesi sipariş iptali üzerinden yapılır.');
    }
    // Hizmet işi: iş sürerken veya bittikten sonra müşteri parayı kendi başına
    // geri çekemez; iptal talebini ekip inceler. Yalnız iptal edilmiş işte iade.
    if (!isCancelledJobStatus(job.status)) {
      throw new HttpsError(
        'failed-precondition',
        'Ödemesi alınmış iş için iptal talebi oluşturun; ekibimiz inceleyip iadeyi yapar.',
      );
    }
  }
  return executeIyzicoReversal({id, ref, payment, operation: operation as ReversalOperation});
}

/**
 * System-initiated full refund (no customer actor) — product orders cancelled
 * before installation, rejected/expired by the seller, or a late payment that
 * arrived for an already-cancelled order. Tries same-day `cancel` first, then
 * `refund`. Idempotent on already-reversed payments; only `paid_held` money is
 * ever reversed here (never released or in-flight payments).
 */
export async function systemRefundIyzicoPayment(
  paymentIntentId: string,
  reason: string,
): Promise<{ ok: boolean; state: string; idempotent: boolean }> {
  const id = String(paymentIntentId ?? '').trim();
  if (!id) return {ok: false, state: 'missing', idempotent: false};
  const ref = db().collection('payments').doc(id);
  const snap = await ref.get();
  if (!snap.exists) return {ok: false, state: 'missing', idempotent: false};
  const payment = snap.data() ?? {};
  const state = String(payment.state ?? '');
  if (state === 'cancelled' || state === 'refunded') return {ok: true, state, idempotent: true};
  if (state !== 'paid_held') {
    throw new HttpsError('failed-precondition', `Ödeme bu durumda iade edilemez: ${state}`);
  }
  try {
    return await executeIyzicoReversal({id, ref, payment, operation: 'cancel', reason});
  } catch (_) {
    const fresh = (await ref.get()).data() ?? {};
    // A parallel call may have reversed it meanwhile; a second refund would fail
    // at iyzico and put the record back to paid_held.
    if (fresh.state === 'cancelled' || fresh.state === 'refunded') {
      return {ok: true, state: String(fresh.state), idempotent: true};
    }
    return executeIyzicoReversal({id, ref, payment: fresh, operation: 'refund', reason});
  }
}

/**
 * Staff: cancel a paid service job and give the customer everything back. The
 * job is cancelled first, so it cannot be closed and paid out meanwhile; when
 * iyzico fails, calling again only repeats the refund. Money that already went
 * to the usta is never touched here. Product orders have their own way
 * (cancelProductOrder).
 */
export async function adminRefundJobPaymentHandler(request: CallableRequest<{ jobId?: string; reason?: string }>) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'refunds.approve');
  const jobId = String(request.data?.jobId ?? '').trim();
  const reason = String(request.data?.reason ?? '').trim().slice(0, 500);
  if (!jobId || jobId.includes('/')) throw new HttpsError('invalid-argument', 'İş bilgisi gerekli.');
  if (!reason) throw new HttpsError('invalid-argument', 'İade nedenini yazın.');

  const jobRef = db().collection('jobs').doc(jobId);
  const paymentsOfJob = db().collection('payments').where('jobId', '==', jobId);
  const now = admin.firestore.FieldValue.serverTimestamp();
  const { job, held } = await db().runTransaction(async (tx) => {
    const [jobSnap, payments] = await Promise.all([tx.get(jobRef), tx.get(paymentsOfJob)]);
    if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
    const data = jobSnap.data() ?? {};
    if (String(data.jobKind ?? '') === 'product_install') {
      throw new HttpsError('failed-precondition', 'Ürün siparişi iadesi sipariş iptali üzerinden yapılır.');
    }
    const states = payments.docs.map((doc) => String(doc.data().state ?? ''));
    if (states.some((state) => ['release_pending', 'release_failed', 'provider_release_approved', 'refund_pending'].includes(state))) {
      throw new HttpsError('failed-precondition', 'Bu işin parası ustaya gönderilmiş ya da işlemde. İadeyi iyzico panelinden kontrol edin.');
    }
    const ids = payments.docs.filter((doc) => doc.data().state === 'paid_held').map((doc) => doc.id);
    if (!ids.length) throw new HttpsError('failed-precondition', 'Bu işte iade edilecek ödeme yok.');
    if (!isCancelledJobStatus(data.status)) {
      if (!isOpenCustomerJobStatus(data.status)) {
        throw new HttpsError('failed-precondition', 'Tamamlanmış iş buradan iade edilemez.');
      }
      tx.update(jobRef, {
        status: 'cancelled',
        offerStatus: 'closed',
        previousStatus: data.status ?? null,
        cancelledAt: now,
        cancelledBy: ctx.staffId,
        cancellationSource: 'staff_refund',
        cancelReason: reason,
        lastStatusAt: now,
        updatedAt: now,
      });
    }
    return { job: data, held: ids };
  });

  for (const id of held) await systemRefundIyzicoPayment(id, `staff_refund: ${reason}`);
  await jobRef.update({ paymentState: 'refunded', paymentStage: 'refunded', updatedAt: now });
  await db().collection('adminAuditEvents').add({
    actorUid: ctx.staffId, action: 'service_job_refunded', targetType: 'job', targetId: jobId,
    paymentIntentIds: held, reason, serverTimestamp: now,
  });
  const customerId = String(job.customerId ?? '');
  // The money is back already: a failure below must not read as a failed refund.
  await Promise.allSettled([
    releaseCustomerActiveFlow(customerId, { onlyIfJobId: jobId }),
    createNotificationForUser(
      customerId,
      'paymentStatus',
      {
        title: 'Ödemeniz iade edildi',
        body: 'İşiniz iptal edildi ve ödemenizin tamamı iade edildi. Tutarın kartınıza yansıma süresi bankanıza bağlıdır.',
        emailSubject: 'Cleanza | Ödemeniz iade edildi',
        relatedJobId: jobId,
        actionRoute: '/job_detail',
      },
      { notificationId: `${jobId}_staff_refund_customer`, channelAllowlist: ['inApp', 'email'] },
    ),
  ]);
  return { ok: true as const, refunded: held.length };
}

export const adminRefundJobPayment = onCall(
  {secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY], enforceAppCheck: true},
  adminRefundJobPaymentHandler,
);

export const reverseIyzicoPayment = onCall(
  {secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY], enforceAppCheck: true},
  reverseIyzicoPaymentHandler,
);
