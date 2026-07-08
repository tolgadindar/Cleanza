import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { isSimpleTestEmail } from '../test_accounts/panel_admin_auth';
import { createNotificationForUser } from '../notifications/notification_engine';

const db = () => adminFirestore();

function parseTruthy(value: unknown): boolean {
  if (value === true) return true;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === '1';
  }
  return false;
}

async function isActiveAdminOrOwner(uid: string, email?: string): Promise<boolean> {
  const adminDoc = await db().collection('admins').doc(uid).get();
  if (adminDoc.exists) {
    const data = adminDoc.data() as Record<string, unknown>;
    const role = String(data.role ?? '').toLowerCase();
    if ((role === 'admin' || role === 'owner') && parseTruthy(data.isActive)) {
      return true;
    }
  }

  const staffDoc = await db().collection('staff').doc(uid).get();
  if (staffDoc.exists) {
    const data = staffDoc.data() as Record<string, unknown>;
    const role = String(data.role ?? '').toLowerCase();
    if (
      (role === 'admin' || role === 'owner' || role === 'super_admin') &&
      (parseTruthy(data.isActive) || parseTruthy(data.active) || data.status === 'active')
    ) {
      return true;
    }
  }

  if (email && isSimpleTestEmail(email)) {
    return false;
  }

  return false;
}

async function assertCanMarkMockPayment(
  request: CallableRequest,
  jobData: Record<string, unknown>,
): Promise<void> {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli');
  }

  const email = (request.auth?.token?.email as string | undefined)?.toLowerCase();
  if (await isActiveAdminOrOwner(uid, email)) {
    return;
  }

  const customerId = String(jobData.customerId ?? jobData.userId ?? '');
  if (customerId !== uid) {
    throw new HttpsError('permission-denied', 'Bu iş için yetkiniz yok');
  }

  const userDoc = await db().collection('users').doc(uid).get();
  const userData = userDoc.data() as Record<string, unknown> | undefined;
  const isTestAccount =
    parseTruthy(userData?.isTestAccount) ||
    (email != null && isSimpleTestEmail(email));

  if (!isTestAccount) {
    throw new HttpsError(
      'permission-denied',
      'Test ödemesi yalnızca test hesapları için kullanılabilir',
    );
  }
}

export const markMockPaymentReceived = onCall(async (request) => {
  const jobId = String(request.data?.jobId ?? '').trim();
  if (!jobId) {
    throw new HttpsError('invalid-argument', 'jobId gerekli');
  }

  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) {
    throw new HttpsError('not-found', 'İş bulunamadı');
  }

  const job = jobSnap.data() as Record<string, unknown>;
  await assertCanMarkMockPayment(request, job);

  const status = String(job.status ?? '').trim();
  if (status !== 'payment_pending') {
    throw new HttpsError(
      'failed-precondition',
      'Test ödemesi yalnızca ödeme bekleyen işler için kullanılabilir',
    );
  }

  const paymentStatus = String(job.paymentStatus ?? '').trim().toLowerCase();
  if (paymentStatus !== 'pending' && paymentStatus !== 'not_paid' && paymentStatus !== 'odeme_alinmadi') {
    throw new HttpsError(
      'failed-precondition',
      'Test ödemesi yalnızca bekleyen ödeme durumunda kullanılabilir',
    );
  }

  const acceptedOfferId = String(job.acceptedOfferId ?? '').trim();
  const acceptedProviderId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
  if (!acceptedOfferId || !acceptedProviderId) {
    throw new HttpsError('failed-precondition', 'Kabul edilmiş teklif veya usta bulunamadı');
  }

  await jobRef.update({
    status: 'payment_received',
    paymentStatus: 'mock_paid',
    paymentProvider: 'mock',
    isMockPayment: true,
    mockPaymentConfirmedAt: adminFieldValue().serverTimestamp(),
    paymentStage: 'inProgress',
    addressLocked: false,
    fullAddressHidden: false,
    addressHiddenUntilPayment: false,
    isPaid: true,
    paidAt: adminFieldValue().serverTimestamp(),
    updatedAt: adminFieldValue().serverTimestamp(),
    lastStatusAt: adminFieldValue().serverTimestamp(),
  });

  const lockPayload = {
    activeJobId: jobId,
    isLockedByActiveJob: true,
    lockReason: 'payment_received_active_job',
    updatedAt: adminFieldValue().serverTimestamp(),
  };
  await db().collection('users').doc(acceptedProviderId).set(lockPayload, { merge: true });
  await db().collection('providers').doc(acceptedProviderId).set(lockPayload, { merge: true });

  await createNotificationForUser(acceptedProviderId, 'paymentStatus', {
    relatedJobId: jobId,
    title: 'Ödeme alındı',
    body: 'Ödeme alındı. İş akışına başlayabilirsiniz.',
    actionRoute: '/provider_job_detail',
  }).catch((error) => {
    console.error('MOCK_PAYMENT_NOTIFY_FAILED', { jobId, acceptedProviderId, error });
  });

  console.log('MOCK_PAYMENT_CONFIRMED', { jobId, acceptedProviderId, acceptedOfferId });
  return { ok: true, jobId, status: 'payment_received', paymentStatus: 'mock_paid' };
});
