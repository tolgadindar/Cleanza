import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { callIyzico, createIyzicoClient } from './iyzico_client';
import { assertIyzicoConfigured, assertIyzicoEnvironmentForRecord, IYZICO_API_KEY, IYZICO_SECRET_KEY, readIyzicoConfig } from './iyzico_config';
import {
  assertJobClosureForReleaseWithHolds,
  assertProviderReleaseActor,
  PaymentVerificationError,
  validatePaymentRecordForJob,
} from './payment_verification';
import { assertLiveFinanceOwnership, assertPrivateFinanceIsolation, isApprovedFinanceProfile } from './provider_finance_private';

const db = () => admin.firestore();

function readString(value: unknown): string {
  return String(value ?? '').trim();
}

async function resolvePaymentContext(request: CallableRequest<{ paymentIntentId?: string; jobId?: string }>) {
  let paymentId = readString(request.data?.paymentIntentId);
  const jobIdInput = readString(request.data?.jobId);

  if (!paymentId && jobIdInput) {
    const jobSnap = await db().collection('jobs').doc(jobIdInput).get();
    if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
    paymentId = readString(jobSnap.data()?.paymentIntentId);
  }

  if (!paymentId) throw new HttpsError('invalid-argument', 'Ödeme kaydı zorunludur.');

  const ref = db().collection('payments').doc(paymentId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Ödeme kaydı bulunamadı.');

  const payment = snap.data() ?? {};
  const jobId = readString(payment.jobId);
  if (!jobId) throw new HttpsError('failed-precondition', 'Ödeme kaydı doğrulanamadı.');

  const jobSnap = await db().collection('jobs').doc(jobId).get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');

  return { paymentId, ref, payment, jobId, job: jobSnap.data() ?? {} };
}

export async function approveIyzicoProviderReleaseHandler(
  request: CallableRequest<{ paymentIntentId?: string; jobId?: string }>,
) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const actorUid = request.auth.uid;
  const { paymentId, ref, payment, jobId, job } = await resolvePaymentContext(request);

  if (payment.state === 'provider_release_approved') {
    return { ok: true, state: payment.state, idempotent: true };
  }

  try {
    assertProviderReleaseActor(job, payment, actorUid);
    validatePaymentRecordForJob({
      paymentId,
      payment,
      jobId,
      job,
      purpose: 'release',
    });
  } catch (error) {
    if (error instanceof PaymentVerificationError) {
      if (error.code === 'PROVIDER_NOT_ASSIGNED') {
        throw new HttpsError('permission-denied', 'Bu ödeme için yetkiniz yok.');
      }
      throw new HttpsError('failed-precondition', 'Ödeme kaydı doğrulanamadı.');
    }
    throw error;
  }

  const finance = await db().collection('providerFinancePrivate').doc(actorUid).get();
  if (!finance.exists) throw new HttpsError('failed-precondition', 'Ödeme hesabı bilgileri eksik.');
  if (payment.isTestData === true) {
    assertPrivateFinanceIsolation(finance.data() ?? {}, actorUid, String(payment.testRunId ?? ''));
  } else {
    assertLiveFinanceOwnership(finance.data() ?? {}, actorUid);
  }
  const financeData = finance.data() ?? {};
  if (!isApprovedFinanceProfile(financeData)) {
    throw new HttpsError('failed-precondition', 'Ödeme profili muhasebe onayı bekliyor.');
  }

  const [deliverySnap, correctionSnap] = await Promise.all([
    db().collection('finalDeliveries').where('jobId', '==', jobId).limit(1).get(),
    db().collection('jobCorrections').where('jobId', '==', jobId).where('status', 'in', ['open', 'resubmitted', 'in_progress']).limit(1).get(),
  ]);

  try {
    await assertJobClosureForReleaseWithHolds(job, !deliverySnap.empty, !correctionSnap.empty, jobId, paymentId);
  } catch (error) {
    if (error instanceof PaymentVerificationError) {
      throw new HttpsError('failed-precondition', error.message);
    }
    throw error;
  }

  if (financeData.legalStatus === 'PERSONAL_NON_TAXPAYER') {
    const voucherId = `${actorUid}_${jobId}_${paymentId}`;
    const voucher = await db().collection('expenseVouchersPrivate').doc(voucherId).get();
    if (!voucher.exists || voucher.data()?.state !== 'payment_authorized') {
      throw new HttpsError('failed-precondition', 'Onaylı gider pusulası olmadan ödeme bırakılamaz.');
    }
  }

  const paymentTransactionId = readString(payment.paymentTransactionId);
  if (!paymentTransactionId) {
    throw new HttpsError('failed-precondition', 'iyzico işlem kırılımı doğrulanamadı.');
  }

  const config = readIyzicoConfig();
  assertIyzicoConfigured(config);
  const paymentEnvironment = assertIyzicoEnvironmentForRecord(
    config,
    payment.isTestData === true,
    payment.environment,
  );
  await ref.update({ state: 'release_pending', updatedAt: admin.firestore.FieldValue.serverTimestamp() });
  try {
    const client = createIyzicoClient(config);
    const result: any = await callIyzico(client.approval.create.bind(client.approval), {
      locale: 'tr',
      conversationId: `release_${paymentId}`,
      paymentTransactionId,
    });
    if (result.status !== 'success') throw new Error('approval_failed');
    const now = admin.firestore.FieldValue.serverTimestamp();
    await ref.update({ state: 'provider_release_approved', releasedAt: now, updatedAt: now });
    await db().collection('jobs').doc(jobId).set(
      {
        paymentState: 'provider_release_approved',
        paymentStage: 'released',
        updatedAt: now,
      },
      { merge: true },
    );
    await db().collection('paymentAuditEvents').add({
      paymentIntentId: paymentId,
      eventType: 'provider_release_approved',
      environment: paymentEnvironment,
      createdAt: now,
    });
    return { ok: true, state: 'provider_release_approved', idempotent: false };
  } catch (_) {
    await ref.update({
      state: 'release_failed',
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    throw new HttpsError('unavailable', 'Ödeme aktarımı tamamlanamadı. Daha sonra tekrar deneyin.');
  }
}

export const approveIyzicoProviderRelease = onCall(
  { secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY], enforceAppCheck: true },
  approveIyzicoProviderReleaseHandler,
);
