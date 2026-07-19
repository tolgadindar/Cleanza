import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import {
  assertLegalRequirements,
  LegalProtectedAction,
} from '../legal/legal_acceptance_assert';
import { createNotificationForUser } from '../notifications/notification_engine';
import { unlockDependentJobsForParent } from '../marketplace/discovery_workplan';

const db = () => adminFirestore();

const FIXED_TEST_OTP = '123456';

function isMockPaymentJob(job: Record<string, unknown>): boolean {
  return (
    job.isMockPayment === true ||
    String(job.paymentStatus ?? '') === 'mock_paid' ||
    String(job.paymentProvider ?? '') === 'mock'
  );
}

/**
 * Reads the provider lock state from either providers/{uid} or users/{uid}.
 * Only these server-owned docs are trusted for the lock gate.
 */
async function readProviderLock(
  providerId: string,
): Promise<{ activeJobId: string | null; isLocked: boolean }> {
  const providerSnap = await db().collection('providers').doc(providerId).get();
  if (providerSnap.exists) {
    const data = providerSnap.data() as Record<string, unknown>;
    if (data.activeJobId != null || data.isLockedByActiveJob != null) {
      return {
        activeJobId: (data.activeJobId as string | null) ?? null,
        isLocked: data.isLockedByActiveJob === true,
      };
    }
  }
  const userSnap = await db().collection('users').doc(providerId).get();
  if (userSnap.exists) {
    const data = userSnap.data() as Record<string, unknown>;
    return {
      activeJobId: (data.activeJobId as string | null) ?? null,
      isLocked: data.isLockedByActiveJob === true,
    };
  }
  return { activeJobId: null, isLocked: false };
}

/**
 * Provider-driven OTP completion gate.
 *
 * The accepted provider enters the 6-digit code the customer received.
 * A correct code completes the job and releases the provider lock.
 * A wrong code returns a Turkish error and changes nothing.
 */
export const confirmJobOtp = onCall(async (request: CallableRequest) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli');
  }

  const jobId = String(request.data?.jobId ?? '').trim();
  const otp = String(request.data?.otp ?? '').trim();
  if (!jobId) {
    throw new HttpsError('invalid-argument', 'jobId gerekli');
  }
  if (!otp) {
    throw new HttpsError('invalid-argument', 'Onay kodu gerekli');
  }

  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) {
    throw new HttpsError('not-found', 'İş bulunamadı');
  }

  const job = jobSnap.data() as Record<string, unknown>;
  const providerId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();

  // Security: caller must be the accepted provider for this job.
  if (!providerId || providerId !== uid) {
    throw new HttpsError('permission-denied', 'Bu işlem için yetkiniz yok');
  }

  // Security: provider must be locked to this exact job.
  const lock = await readProviderLock(providerId);
  if (lock.activeJobId !== jobId || !lock.isLocked) {
    throw new HttpsError(
      'failed-precondition',
      'Bu iş için aktif kilit bulunamadı',
    );
  }

  const status = String(job.status ?? '').trim();

  // Idempotent: already closed → deny duplicate completion (Law 17).
  if (status === 'completed' || job.completedAt != null) {
    throw new HttpsError(
      'failed-precondition',
      'Bu iş zaten tamamlandı',
    );
  }

  if (status !== 'otp_pending') {
    throw new HttpsError(
      'failed-precondition',
      'OTP onayı bu aşamada yapılamaz',
    );
  }

  const workflow = (job.workflow as Record<string, unknown> | undefined) ?? {};
  const storedOtp = String(workflow.testOtp ?? '').trim();
  const mock = isMockPaymentJob(job);
  const strictSuperTest =
    job.isTestData === true &&
    String(job.testRunId ?? '').trim().length > 0 &&
    mock;

  // FIXED_TEST_OTP is Super Test / mock only — never production (Law 11 + 17).
  const acceptedCodes = new Set<string>();
  if (storedOtp) {
    acceptedCodes.add(storedOtp);
  }
  if (strictSuperTest) {
    acceptedCodes.add(FIXED_TEST_OTP);
  }

  if (acceptedCodes.size === 0 || !acceptedCodes.has(otp)) {
    console.log('CONFIRM_JOB_OTP_WRONG', { jobId, providerId });
    throw new HttpsError('invalid-argument', 'Onay kodu hatalı.');
  }

  const customerId = String(job.customerId ?? job.userId ?? '').trim();
  const milestoneId =
    String(request.data?.milestoneId ?? '').trim() ||
    String(job.milestoneId ?? '').trim() ||
    String(job.activeMilestoneId ?? '').trim() ||
    String(workflow.milestoneId ?? '').trim() ||
    '';
  const isTestData =
    job.isTestData === true ||
    mock ||
    String(job.testRunId ?? '').trim().length > 0;

  // Legal gate mirrors Flutter customer_final_delivery matrix (OTP + final delivery).
  if (customerId) {
    await assertLegalRequirements({
      uid: customerId,
      actionKey: LegalProtectedAction.customerFinalDelivery,
      isTestData,
      scope: {
        jobId,
        milestoneId: milestoneId || null,
      },
    });
  }

  const ts = adminFieldValue().serverTimestamp();

  const jobPayload: Record<string, unknown> = {
    status: 'completed',
    completedAt: ts,
    completedDate: ts,
    updatedAt: ts,
    lastStatusAt: ts,
    workflow: {
      ...workflow,
      otpRequired: true,
      otpConfirmed: true,
      customerOtpConfirmedAt: ts,
      completedAt: ts,
    },
  };
  if (mock) {
    jobPayload.paymentReleaseStatus = 'mock_released';
    jobPayload.payoutStatus = 'mock_completed';
    jobPayload.paymentStage = 'released';
    (jobPayload.workflow as Record<string, unknown>).mockPaymentReleasedAt = ts;
  }

  await jobRef.set(jobPayload, { merge: true });

  // Release the provider lock on both server-owned docs.
  const lockPayload = {
    activeJobId: adminFieldValue().delete(),
    isLockedByActiveJob: false,
    lockReason: adminFieldValue().delete(),
    updatedAt: ts,
  };
  await db().collection('users').doc(providerId).set(lockPayload, { merge: true });
  await db().collection('providers').doc(providerId).set(lockPayload, { merge: true });

  await Promise.all([
    customerId
      ? createNotificationForUser(customerId, 'paymentStatus', {
          relatedJobId: jobId,
          title: 'İş tamamlandı.',
          body: 'İşiniz onaylandı ve tamamlandı.',
          actionRoute: '/job_detail',
        }).catch((error) => {
          console.error('CONFIRM_JOB_OTP_CUSTOMER_NOTIFY_FAILED', { jobId, error });
        })
      : Promise.resolve(null),
    createNotificationForUser(providerId, 'paymentStatus', {
      relatedJobId: jobId,
      title: 'İş tamamlandı. Yeni işler için müsaitsiniz.',
      body: 'İş kapandı. Yeni işlere teklif verebilirsiniz.',
      actionRoute: '/provider_home',
    }).catch((error) => {
      console.error('CONFIRM_JOB_OTP_PROVIDER_NOTIFY_FAILED', { jobId, error });
    }),
  ]);

  // Admin / task log entry for auditability.
  await db()
    .collection('job_task_logs')
    .add({
      jobId,
      providerId,
      customerId: customerId || null,
      event: 'otp_completed',
      message: 'İş OTP ile tamamlandı.',
      isMockPayment: mock,
      createdAt: ts,
    })
    .catch((error) => {
      console.error('CONFIRM_JOB_OTP_TASKLOG_FAILED', { jobId, error });
    });

  console.log('CONFIRM_JOB_OTP_SUCCESS', { jobId, providerId, mock });

  // Phase 06: unlock next dependency-ready packages after child OTP closure.
  const parentId = String(job.parentDiscoveryJobId ?? '').trim();
  let unlockedChildIds: string[] = [];
  if (parentId) {
    try {
      unlockedChildIds = await unlockDependentJobsForParent(parentId);
      console.log('CONFIRM_JOB_OTP_UNLOCKED_DEPENDENTS', {
        jobId,
        parentId,
        unlockedChildIds,
      });
    } catch (error) {
      console.error('CONFIRM_JOB_OTP_UNLOCK_DEPENDENTS_FAILED', {
        jobId,
        parentId,
        error,
      });
    }
  }

  return {
    ok: true,
    jobId,
    status: 'completed',
    otpConfirmed: true,
    paymentReleaseStatus: mock ? 'mock_released' : null,
    payoutStatus: mock ? 'mock_completed' : null,
    unlockedChildIds,
  };
});
