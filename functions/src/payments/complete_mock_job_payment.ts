import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { createNotificationForUser } from '../notifications/notification_engine';

const db = () => adminFirestore();

function isMockPaymentJob(job: Record<string, unknown>): boolean {
  return (
    job.isMockPayment === true ||
    String(job.paymentStatus ?? '') === 'mock_paid' ||
    String(job.paymentProvider ?? '') === 'mock'
  );
}

async function assertCanCompleteMockJob(
  request: CallableRequest,
  job: Record<string, unknown>,
): Promise<void> {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli');
  }

  const customerId = String(job.customerId ?? job.userId ?? '');
  const providerId = String(job.acceptedProviderId ?? job.providerId ?? '');

  if (customerId === uid || providerId === uid) {
    return;
  }

  const staffDoc = await db().collection('staff').doc(uid).get();
  if (staffDoc.exists) {
    const data = staffDoc.data() as Record<string, unknown>;
    const role = String(data.role ?? '').toLowerCase();
    if (
      (role === 'admin' || role === 'owner' || role === 'super_admin') &&
      (data.isActive === true || data.active === true || data.status === 'active')
    ) {
      return;
    }
  }

  throw new HttpsError('permission-denied', 'Bu işlem için yetkiniz yok');
}

export const completeMockJobPayment = onCall(async (request) => {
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
  await assertCanCompleteMockJob(request, job);

  if (!isMockPaymentJob(job)) {
    throw new HttpsError(
      'failed-precondition',
      'Bu işlem yalnızca test ödemeli işler için kullanılabilir',
    );
  }

  const status = String(job.status ?? '').trim();
  if (
    status !== 'otp_pending' &&
    status !== 'work_completed_waiting_otp' &&
    status !== 'work_completed' &&
    status !== 'completed'
  ) {
    throw new HttpsError(
      'failed-precondition',
      'İş bu aşamada test ödeme ile tamamlanamaz',
    );
  }

  const providerId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
  const workflow = (job.workflow as Record<string, unknown> | undefined) ?? {};

  await jobRef.set(
    {
      status: 'completed',
      paymentReleaseStatus: 'mock_released',
      payoutStatus: 'mock_completed',
      paymentStage: 'released',
      completedDate: adminFieldValue().serverTimestamp(),
      completedAt: adminFieldValue().serverTimestamp(),
      updatedAt: adminFieldValue().serverTimestamp(),
      lastStatusAt: adminFieldValue().serverTimestamp(),
      workflow: {
        ...workflow,
        completedAt: adminFieldValue().serverTimestamp(),
        mockPaymentReleasedAt: adminFieldValue().serverTimestamp(),
      },
    },
    { merge: true },
  );

  if (providerId) {
    const lockPayload = {
      activeJobId: adminFieldValue().delete(),
      isLockedByActiveJob: false,
      lockReason: adminFieldValue().delete(),
      updatedAt: adminFieldValue().serverTimestamp(),
    };
    await db().collection('users').doc(providerId).set(lockPayload, { merge: true });
    await db().collection('providers').doc(providerId).set(lockPayload, { merge: true });

    await createNotificationForUser(providerId, 'jobStatusChanged', {
      relatedJobId: jobId,
      title: 'İş tamamlandı',
      body: 'İş tamamlandı. Yeni işler için müsait durumdasınız.',
      actionRoute: '/provider_home',
    }).catch((error) => {
      console.error('MOCK_JOB_COMPLETE_NOTIFY_FAILED', { jobId, providerId, error });
    });
  }

  console.log('MOCK_JOB_PAYMENT_COMPLETED', { jobId, providerId });
  return {
    ok: true,
    jobId,
    status: 'completed',
    paymentReleaseStatus: 'mock_released',
    payoutStatus: 'mock_completed',
  };
});
