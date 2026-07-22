import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { callIyzico, createIyzicoClient } from './iyzico_client';
import { assertIyzicoConfigured, IYZICO_API_KEY, IYZICO_SECRET_KEY, readIyzicoConfig } from './iyzico_config';
import { assertPrivateFinanceIsolation, isApprovedFinanceProfile } from './provider_finance_private';

const db = () => admin.firestore();

export async function approveIyzicoProviderReleaseHandler(request: CallableRequest<{ paymentIntentId?: string }>) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const paymentId = String(request.data?.paymentIntentId ?? '').trim();
  if (!paymentId) throw new HttpsError('invalid-argument', 'Ödeme kaydı zorunludur.');
  const ref = db().collection('payments').doc(paymentId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Ödeme kaydı bulunamadı.');
  const payment = snap.data() ?? {};
  if (String(payment.providerId ?? '') !== request.auth.uid) throw new HttpsError('permission-denied', 'Bu ödeme için yetkiniz yok.');
  const finance = await db().collection('providerFinancePrivate').doc(request.auth.uid).get();
  if (!finance.exists) throw new HttpsError('failed-precondition', 'Ödeme hesabı bilgileri eksik.');
  assertPrivateFinanceIsolation(finance.data() ?? {}, request.auth.uid, String(payment.testRunId ?? ''));
  const financeData = finance.data() ?? {};
  if (!isApprovedFinanceProfile(financeData)) throw new HttpsError('failed-precondition', 'Ödeme profili muhasebe onayı bekliyor.');
  if (payment.state === 'provider_release_approved') return { ok: true, state: payment.state, idempotent: true };
  if (payment.state !== 'paid_held') throw new HttpsError('failed-precondition', 'Ödeme henüz güvenli havuzda değil.');
  const jobId = String(payment.jobId ?? '');
  const [jobSnap, deliverySnap, correctionSnap] = await Promise.all([
    db().collection('jobs').doc(jobId).get(),
    db().collection('finalDeliveries').where('jobId', '==', jobId).limit(1).get(),
    db().collection('jobCorrections').where('jobId', '==', jobId).where('status', 'in', ['open', 'resubmitted', 'in_progress']).limit(1).get(),
  ]);
  const job = jobSnap.data() ?? {};
  const closed = !deliverySnap.empty && correctionSnap.empty && (job.completedAt != null || String(job.status) === 'completed') && (job.otpConfirmedAt != null || job.otpVerified === true || job.otpConfirmed === true);
  if (!closed) throw new HttpsError('failed-precondition', 'OTP, kalite ve kapanış tamamlanmadan ödeme bırakılamaz.');
  if (financeData.legalStatus === 'PERSONAL_NON_TAXPAYER') {
    const voucherId = `${request.auth.uid}_${jobId}_${paymentId}`;
    const voucher = await db().collection('expenseVouchersPrivate').doc(voucherId).get();
    if (!voucher.exists || voucher.data()?.state !== 'payment_authorized') {
      throw new HttpsError('failed-precondition', 'Onaylı gider pusulası olmadan ödeme bırakılamaz.');
    }
  }
  const paymentTransactionId = String(payment.paymentTransactionId ?? '').trim();
  if (!paymentTransactionId) throw new HttpsError('failed-precondition', 'iyzico işlem kırılımı doğrulanamadı.');
  const config = readIyzicoConfig();
  assertIyzicoConfigured(config);
  await ref.update({ state: 'release_pending', updatedAt: admin.firestore.FieldValue.serverTimestamp() });
  try {
    const client = createIyzicoClient(config);
    const result: any = await callIyzico(client.approval.create.bind(client.approval), { locale: 'tr', conversationId: `release_${paymentId}`, paymentTransactionId });
    if (result.status !== 'success') throw new Error('approval_failed');
    const now = admin.firestore.FieldValue.serverTimestamp();
    await ref.update({ state: 'provider_release_approved', releasedAt: now, updatedAt: now });
    await db().collection('paymentAuditEvents').add({ paymentIntentId: paymentId, eventType: 'provider_release_approved', environment: 'sandbox', createdAt: now });
    return { ok: true, state: 'provider_release_approved', idempotent: false };
  } catch (_) {
    await ref.update({ state: 'release_failed', updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    throw new HttpsError('unavailable', 'Ödeme aktarımı tamamlanamadı. Daha sonra tekrar deneyin.');
  }
}

export const approveIyzicoProviderRelease = onCall(
  { secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY], enforceAppCheck: true },
  approveIyzicoProviderReleaseHandler,
);
