import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import {
  assertLegalRequirements,
  LegalProtectedAction,
} from '../legal/legal_acceptance_assert';
import { createNotificationForUser } from '../notifications/notification_engine';
import { unlockDependentJobsForParent } from '../marketplace/discovery_workplan';
import {
  createFinalDeliveryRecord,
  evaluateOtpEligibilityPure,
  isMockPaymentJob,
  MAX_OTP_ATTEMPTS,
  loadOtpGateContext,
  revokeOperationalAddressAccess,
} from '../marketplace/phase10_closure';
import { verifyStoredOtp } from '../marketplace/job_otp_delivery';
import { autoReleaseIyzicoPaymentForJob } from './iyzico_release';
import { IYZICO_API_KEY, IYZICO_SECRET_KEY } from './iyzico_config';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import { isProductInstallJob, smsCodeIsDeliveryAcceptance } from '../marketplace/product_order_core';
import { recordProductOrderCompletion } from '../marketplace/product_orders';

const db = () => adminFirestore();

const FIXED_TEST_OTP = '123456';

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
 * Phase 10 OTP completion gate (customer or accepted provider).
 * Enforces evidence, review, correction, incident, attempt limits,
 * single final delivery, and address revocation.
 */
export const confirmJobOtp = onCall(
  // iyzico keys: the usta's money is released here. Without them the release
  // fails and the payment stays held.
  { secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY, ...NOTIFICATION_CHANNEL_SECRETS] },
  async (request: CallableRequest) => {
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
  const customerId = String(job.customerId ?? job.userId ?? '').trim();
  const actorIsProvider = Boolean(providerId && providerId === uid);
  const actorIsCustomer = Boolean(customerId && customerId === uid);

  if (!actorIsProvider && !actorIsCustomer) {
    throw new HttpsError('permission-denied', 'Bu işlem için yetkiniz yok');
  }

  // Provider path still requires active lock when provider confirms.
  // Ürün + montaj siparişinde satıcının aynı anda birçok siparişi olur;
  // tek-aktif-iş kilidi hiç konmaz, burada da aranmaz.
  const productOrder = isProductInstallJob(job);
  if (actorIsProvider && !actorIsCustomer && !productOrder) {
    const lock = await readProviderLock(providerId);
    if (lock.activeJobId !== jobId || !lock.isLocked) {
      throw new HttpsError(
        'failed-precondition',
        'Bu iş için aktif kilit bulunamadı',
      );
    }
  }

  const userSnap = await db().collection('users').doc(uid).get();
  const user = (userSnap.data() ?? {}) as Record<string, unknown>;
  const activeRun = String(
    user.activeSuperTestRunId ?? user.activeTestRunId ?? '',
  ).trim();

  const gateCtx = await loadOtpGateContext(jobId, job);
  if (gateCtx.hasFinalDelivery && String(job.status) === 'completed') {
    throw new HttpsError('failed-precondition', 'Bu iş zaten tamamlandı');
  }

  const workflow = (job.workflow as Record<string, unknown> | undefined) ?? {};
  const mock = isMockPaymentJob(job);
  // The assigned provider can write `workflow`, so a fixed code found there
  // counts only for test / mock jobs, which never release real money.
  const storedOtp =
    job.isTestData === true || mock ? String(workflow.testOtp ?? '').trim() : '';
  const strictSuperTest =
    job.isTestData === true &&
    String(job.testRunId ?? '').trim().length > 0 &&
    mock;

  const acceptedCodes = new Set<string>();
  if (storedOtp) acceptedCodes.add(storedOtp);
  if (strictSuperTest) acceptedCodes.add(FIXED_TEST_OTP);

  // Real jobs verify against the SMS code's server-only hash. A wrong code is
  // counted even when other gates would pass.
  const verdict = await verifyStoredOtp({
    ownerRef: jobRef,
    scopeId: jobId,
    code: otp,
    testCodes: acceptedCodes,
  });
  const otpMatchesHash = verdict.outcome === 'sms';
  if (verdict.outcome === 'wrong') {
    console.log('CONFIRM_JOB_OTP_WRONG', { jobId, uid, attempts: verdict.attempts });
  }
  if (verdict.outcome === 'locked' || (verdict.outcome === 'wrong' && verdict.attempts >= MAX_OTP_ATTEMPTS)) {
    throw new HttpsError(
      'resource-exhausted',
      'Onay kodu deneme limiti aşıldı. Destek ile iletişime geçin.',
    );
  }
  if (verdict.outcome === 'wrong') {
    throw new HttpsError('invalid-argument', 'Onay kodu hatalı.');
  }

  const eligibility = evaluateOtpEligibilityPure({
    job,
    evidenceDocs: gateCtx.evidenceDocs,
    openCorrectionCount: gateCtx.openCorrectionCount,
    reviewApproved: gateCtx.reviewApproved,
    blockingIncidentOpen: gateCtx.blockingIncidentOpen,
    actorUid: uid,
    actorIsCustomer,
    actorIsProvider,
    activeSuperTestRunId: activeRun,
    otpAttempts: verdict.attempts,
  });

  if (!eligibility.ok) {
    throw new HttpsError(
      eligibility.code === 'UNAUTHORIZED' ? 'permission-denied' : 'failed-precondition',
      eligibility.message ?? 'OTP onayı bu aşamada yapılamaz',
      { code: eligibility.code, reasons: eligibility.reasons },
    );
  }

  if (gateCtx.hasFinalDelivery) {
    throw new HttpsError(
      'failed-precondition',
      'Bu iş için teslim kaydı zaten oluşturuldu.',
      { code: 'DUPLICATE_FINAL_DELIVERY' },
    );
  }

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

  const acceptedBySmsCode = smsCodeIsDeliveryAcceptance({
    isProductOrder: productOrder,
    // The customer's own approval step in the app (approveJobQualityReview),
    // read from the server-only review record.
    customerApprovedWork: gateCtx.customerReviewRecorded,
    actorIsProvider,
    actorIsCustomer,
    matchedSmsCode: otpMatchesHash,
  });
  if (customerId && !acceptedBySmsCode) {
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

  const delivery = await createFinalDeliveryRecord({
    jobId,
    job,
    actorUid: uid,
    otpConfirmedBy: uid,
  });

  const jobPayload: Record<string, unknown> = {
    status: 'completed',
    completedAt: ts,
    completedDate: ts,
    updatedAt: ts,
    lastStatusAt: ts,
    progressPercent: 100,
    finalDeliveryId: delivery.finalDeliveryId,
    operationalAddressRevoked: true,
    ...(productOrder
      ? { productOrder: { ...((job.productOrder as Record<string, unknown>) ?? {}), stage: 'completed', completedAt: ts } }
      : {}),
    workflow: {
      ...workflow,
      otpCodeHash: adminFieldValue().delete(),
      otpRequired: true,
      otpConfirmed: true,
      otpUsedAt: ts,
      customerOtpConfirmedAt: ts,
      completedAt: ts,
      finalDeliveryId: delivery.finalDeliveryId,
      // How the buyer approved the delivery, kept for a later dispute.
      ...(acceptedBySmsCode
        ? { deliveryAcceptedVia: productOrder ? 'sms_code_given_to_seller' : 'customer_approval_and_sms_code' }
        : {}),
    },
  };
  if (mock) {
    jobPayload.paymentReleaseStatus = 'mock_released';
    jobPayload.payoutStatus = 'mock_completed';
    jobPayload.paymentStage = 'released';
    (jobPayload.workflow as Record<string, unknown>).mockPaymentReleasedAt = ts;
  }

  await jobRef.set(jobPayload, { merge: true });

  const revoked = await revokeOperationalAddressAccess(jobId, {
    ...job,
    ...jobPayload,
  });

  if (productOrder) {
    await recordProductOrderCompletion(jobId, job).catch((error) =>
      console.error('CONFIRM_JOB_OTP_PRODUCT_COMPLETION_FAILED', { jobId, error }),
    );
  }

  if (providerId && !productOrder) {
    const lockPayload = {
      activeJobId: adminFieldValue().delete(),
      isLockedByActiveJob: false,
      lockReason: adminFieldValue().delete(),
      updatedAt: ts,
    };
    await db().collection('users').doc(providerId).set(lockPayload, { merge: true });
    await db().collection('providers').doc(providerId).set(lockPayload, { merge: true });
  }

  // Gerçek (mock olmayan) ödemede hakediş otomatik serbest bırakılır — usta
  // tarafında manuel bir "serbest bırak" düğmesi hiç bağlanmamıştı (owner
  // kararı, 2026-10-07). Asla job kapanışını bloklamaz/başarısız etmez;
  // başarısız olursa ödeme paid_held'de kalır, CRM Hakedişler sekmesinde
  // görünür ve orada çözülür.
  if (!mock) {
    // Awaited: work left running after the response may never finish.
    await autoReleaseIyzicoPaymentForJob(jobId);
  }

  await Promise.all([
    customerId
      ? createNotificationForUser(customerId, 'reviewRequest', {
          relatedJobId: jobId,
          title: 'Son işinizi değerlendirmek ister misiniz?',
          body: 'İşiniz tamamlandı. Ustanızı puanlayın ve deneyiminizi paylaşın.',
          actionRoute: '/job_detail',
        }, {
          notificationId: `${customerId}_reviewRequest_${jobId}`,
        }).catch((error) => {
          console.error('CONFIRM_JOB_OTP_CUSTOMER_NOTIFY_FAILED', { jobId, error });
        })
      : Promise.resolve(null),
    providerId
      ? createNotificationForUser(providerId, 'paymentStatus', {
          relatedJobId: jobId,
          title: 'İş tamamlandı. Yeni işler için müsaitsiniz.',
          body: 'İş kapandı. Yeni işlere teklif verebilirsiniz.',
          actionRoute: '/provider_home',
        }).catch((error) => {
          console.error('CONFIRM_JOB_OTP_PROVIDER_NOTIFY_FAILED', { jobId, error });
        })
      : Promise.resolve(null),
  ]);

  await db()
    .collection('job_task_logs')
    .add({
      jobId,
      providerId: providerId || null,
      customerId: customerId || null,
      event: 'otp_completed',
      message: 'İş OTP ile tamamlandı.',
      finalDeliveryId: delivery.finalDeliveryId,
      addressViewersRevoked: revoked,
      isMockPayment: mock,
      createdAt: ts,
    })
    .catch((error) => {
      console.error('CONFIRM_JOB_OTP_TASKLOG_FAILED', { jobId, error });
    });

  console.log('CONFIRM_JOB_OTP_SUCCESS', {
    jobId,
    uid,
    mock,
    finalDeliveryId: delivery.finalDeliveryId,
    deliveryCreated: delivery.created,
    revoked,
  });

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
    finalDeliveryId: delivery.finalDeliveryId,
    finalDeliveryCreated: delivery.created,
    addressViewersRevoked: revoked,
    paymentReleaseStatus: mock ? 'mock_released' : null,
    payoutStatus: mock ? 'mock_completed' : null,
    unlockedChildIds,
  };
},
);
