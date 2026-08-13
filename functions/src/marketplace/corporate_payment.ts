/**
 * Phase 08 — corporate mock payment (Finance-authorized, Super Test only).
 * Never calls iyzico / PayTR / real money.
 */
import { createHash, randomBytes } from 'node:crypto';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import {
  assertLegalRequirements,
  LegalProtectedAction,
} from '../legal/legal_acceptance_assert';
import {
  membershipCanFinance,
  ORG_ROLES,
  resolveOrgMembership,
} from './organization_membership';
import { assertCumulativeBudget } from './corporate_recurring_system';

const db = () => adminFirestore();

function assertAuth(request: CallableRequest): string {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli');
  return uid;
}

/** Strict Super Test corporate mock payment. */
export const markCorporateMockPayment = onCall(
  { region: 'us-central1', invoker: 'public' },
  async (request) => {
  const uid = assertAuth(request);
  const jobId = String(request.data?.jobId ?? '').trim();
  const offerId = String(request.data?.offerId ?? '').trim();
  const organizationId = String(request.data?.organizationId ?? '').trim();
  const idempotencyKey =
    String(request.data?.idempotencyKey ?? '').trim() ||
    `corp_pay_${jobId}_${offerId}`;

  if (!jobId || !organizationId) {
    throw new HttpsError(
      'invalid-argument',
      'jobId ve organizationId gerekli',
    );
  }

  const userSnap = await db().collection('users').doc(uid).get();
  const user = (userSnap.data() || {}) as Record<string, unknown>;
  const isSuper =
    user.isTestAccount === true && user.isSuperTestAccount === true;
  if (!isSuper) {
    throw new HttpsError(
      'failed-precondition',
      'Kurumsal mock ödeme yalnızca Süper Test hesabı içindir',
    );
  }

  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'Talep bulunamadı');
  const job = (jobSnap.data() || {}) as Record<string, unknown>;

  if (String(job.organizationId ?? '') !== organizationId) {
    throw new HttpsError('permission-denied', 'Kurum bağlamı eşleşmiyor');
  }
  if (job.isTestData !== true) {
    throw new HttpsError(
      'failed-precondition',
      'Üretim kurumsal ödemesi bu yoldan yapılamaz',
    );
  }
  const testRunId = String(job.testRunId ?? '').trim();
  const activeRun = String(user.activeSuperTestRunId ?? '').trim();
  if (!testRunId || !activeRun || testRunId !== activeRun) {
    throw new HttpsError(
      'permission-denied',
      'testRunId izolasyonu başarısız',
    );
  }

  if (String(job.approvalStatus ?? '') !== 'approved') {
    throw new HttpsError(
      'failed-precondition',
      'Onaylanmamış talep için ödeme yapılamaz',
    );
  }

  const actorKey = String(request.data?.actorKey ?? '').trim();
  const membership = await resolveOrgMembership(uid, organizationId, {
    preferredRoles: [ORG_ROLES.finance, ORG_ROLES.owner],
    actorKey: actorKey || undefined,
    actingRole: String(request.data?.actingRole ?? ORG_ROLES.finance),
  });
  if (!membershipCanFinance(membership)) {
    throw new HttpsError(
      'permission-denied',
      'Finans yetkisi olmadan ödeme başlatılamaz',
    );
  }
  // Explicit SoD: requester/viewer/approver without finance cannot pay.
  if (
    actorKey === 'supertest:corporate_requester' ||
    actorKey === 'supertest:corporate_viewer' ||
    actorKey === 'supertest:corporate_approver'
  ) {
    throw new HttpsError(
      'permission-denied',
      'Bu aktör kurumsal ödeme başlatamaz',
    );
  }

  const selectedOfferId =
    offerId ||
    String(job.acceptedOfferId ?? job.selectedOfferId ?? '').trim();
  if (!selectedOfferId) {
    throw new HttpsError(
      'failed-precondition',
      'Seçilmiş teklif yok',
    );
  }

  const paymentStatus = String(job.paymentStatus ?? '').trim();
  if (
    paymentStatus === 'odemeAlindi' ||
    paymentStatus === 'paid' ||
    paymentStatus === 'succeeded' ||
    job.corporateMockPaymentCompleted === true
  ) {
    return {
      ok: true,
      jobId,
      duplicate: true,
      paymentId: String(job.corporatePaymentId ?? ''),
      assignmentId: String(job.assignedProviderId ?? job.providerId ?? ''),
    };
  }

  if (job.budgetBlocked === true) {
    throw new HttpsError(
      'failed-precondition',
      'Bütçe aşımı nedeniyle ödeme engellendi',
    );
  }

  await assertLegalRequirements({
    uid,
    actionKey: LegalProtectedAction.corporatePayment,
    isTestData: true,
    testRunId,
    scope: {
      organizationId,
      jobId,
      offerId: selectedOfferId,
      paymentId: idempotencyKey,
    },
  });

  const paymentId = `cpay_${createHash('sha256')
    .update(idempotencyKey)
    .digest('hex')
    .slice(0, 24)}`;
  const paymentRef = db().collection('payments').doc(paymentId);
  const existingPay = await paymentRef.get();
  if (existingPay.exists) {
    return {
      ok: true,
      jobId,
      duplicate: true,
      paymentId,
      assignmentId: String(job.assignedProviderId ?? job.providerId ?? ''),
    };
  }

  const offerSnap = await db().collection('offers').doc(selectedOfferId).get();
  const offer = offerSnap.exists
    ? ((offerSnap.data() || {}) as Record<string, unknown>)
    : {};
  const providerId = String(
    offer.providerId ?? job.acceptedProviderId ?? job.providerId ?? '',
  ).trim();

  // P1: the request was approved against job.estimatedAmount, but the actually
  // accepted offer price can differ — re-validate the REAL amount against
  // budget policy here, replacing (not adding to) this job's own reservation,
  // so a lowballed estimate can't be used to sneak an over-budget offer through.
  const finalAmount = Number(offer.price ?? job.estimatedAmount ?? 0);
  const budgetPolicy = (job.budgetPolicy || {}) as Record<string, unknown>;
  const perRequestLimit =
    typeof budgetPolicy.perRequestLimit === 'number' ? budgetPolicy.perRequestLimit : null;
  const reservationId = `bres_${jobId}`;
  if (perRequestLimit != null && finalAmount > perRequestLimit) {
    await jobRef.update({
      budgetBlocked: true,
      budgetBlockReason: 'per_request_limit_final_offer',
      updatedAt: adminFieldValue().serverTimestamp(),
    });
    throw new HttpsError(
      'failed-precondition',
      'Bütçe aşımı: kabul edilen teklif tutarı limiti aşıyor',
      { code: 'PER_REQUEST_BUDGET_EXCEEDED' },
    );
  }
  try {
    await assertCumulativeBudget({
      organizationId,
      serviceLocationId: String(job.serviceLocationId ?? ''),
      categoryId: String(job.category ?? job.serviceId ?? ''),
      amount: finalAmount,
      budgetPolicy,
      excludeReservationId: reservationId,
    });
  } catch (error) {
    await jobRef.update({
      budgetBlocked: true,
      budgetBlockReason:
        error instanceof HttpsError
          ? String((error.details as { code?: string })?.code ?? 'cumulative_limit_final_offer')
          : 'cumulative_limit_final_offer',
      updatedAt: adminFieldValue().serverTimestamp(),
    });
    throw error;
  }

  const batch = db().batch();
  batch.set(paymentRef, {
    paymentId,
    jobId,
    offerId: selectedOfferId,
    organizationId,
    customerId: String(job.customerId ?? uid),
    providerId: providerId || null,
    amount: finalAmount,
    currency: 'TRY',
    status: 'succeeded',
    method: 'mock_corporate',
    isMock: true,
    isTestData: true,
    testRunId,
    idempotencyKey,
    paidByUserId: uid,
    paidByRole: String(membership.role ?? 'finance'),
    actorKey: 'supertest:corporate_finance',
    createdAt: adminFieldValue().serverTimestamp(),
    updatedAt: adminFieldValue().serverTimestamp(),
  });

  const jobPatch: Record<string, unknown> = {
    paymentStatus: 'odemeAlindi',
    corporateMockPaymentCompleted: true,
    corporatePaymentId: paymentId,
    acceptedOfferId: selectedOfferId,
    status: providerId ? 'payment_received' : 'payment_received',
    fullAddressHidden: false,
    addressLocked: false,
    addressHiddenUntilPayment: false,
    updatedAt: adminFieldValue().serverTimestamp(),
    lastStatusAt: adminFieldValue().serverTimestamp(),
  };
  if (providerId) {
    jobPatch.providerId = providerId;
    jobPatch.assignedProviderId = providerId;
    jobPatch.acceptedProviderId = providerId;
    const viewers = Array.isArray(job.addressViewerUids)
      ? [...(job.addressViewerUids as unknown[]).map(String)]
      : [];
    if (!viewers.includes(providerId)) viewers.push(providerId);
    jobPatch.addressViewerUids = viewers;
  }
  batch.update(jobRef, jobPatch);

  batch.set(
    db().collection('corporateBudgetReservations').doc(reservationId),
    {
      reservationId,
      organizationId,
      jobId,
      amount: finalAmount,
      status: 'consumed',
      isTestData: true,
      testRunId,
      updatedAt: adminFieldValue().serverTimestamp(),
    },
    { merge: true },
  );

  await batch.commit();

  return {
    ok: true,
    jobId,
    paymentId,
    assignmentId: providerId || null,
    duplicate: false,
  };
  },
);

export const __corporatePaymentTestHooks = {
  membershipCanFinance,
  resolveOrgMembership,
};
