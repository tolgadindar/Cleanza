/**
 * Keşif operatörü kabul isteği akışı.
 *
 * Akış: discovery_request_open → operatör kabul isteği → müşteri seçer →
 * ödeme → otomatik atama → saha keşif görevi.
 */

import { separateBuyerOwnerUid } from '../identity/phone_identity_registry';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { computeDiscoveryPricing } from './discovery_pricing';
import { createNotificationForUser } from '../notifications/notification_engine';
import {
  assertLegalRequirements,
  LegalProtectedAction,
} from '../legal/legal_acceptance_assert';
import {
  isDiscoveryAdvanceAllowed,
  isDiscoveryAdvanceIdempotent,
} from './discovery_workflow_order';

const db = () => adminFirestore();

const OPEN_DISCOVERY_PARENT_STATUSES = new Set([
  'discovery_request_open',
  'waiting_operator_requests',
  'operator_requests_received',
  'discovery_assignment_pending',
  'discovery_required',
]);

const OPEN_DISCOVERY_STATUSES = new Set([
  'waiting_operator_requests',
  'operator_requests_received',
  'request_open',
  'pending',
]);

function parseTruthy(value: unknown): boolean {
  if (value === true) return true;
  if (typeof value === 'string') {
    const n = value.trim().toLowerCase();
    return n === 'true' || n === '1';
  }
  return false;
}

function isDiscoveryOperator(op: Record<string, unknown>): boolean {
  const role = String(op.providerRole ?? op.primaryRole ?? '').toLowerCase();
  const roles = Array.isArray(op.roles) ? op.roles.map((r) => String(r).toLowerCase()) : [];
  return (
    parseTruthy(op.isDiscoveryOperator) ||
    parseTruthy(op.isDiscoveryProvider) ||
    role === 'discovery_operator' ||
    role === 'provider_discovery' ||
    roles.includes('discovery') ||
    roles.includes('discovery_operator')
  );
}

async function assertDiscoveryOperator(uid: string): Promise<Record<string, unknown>> {
  const snap = await db().collection('users').doc(uid).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Kullanıcı bulunamadı');
  const op = snap.data() as Record<string, unknown>;
  if (!isDiscoveryOperator(op)) {
    throw new HttpsError('permission-denied', 'Bu işlem yalnızca Saha Keşif Operatörü içindir');
  }
  if (!parseTruthy(op.isActive) && op.status !== 'approved' && op.providerStatus !== 'approved') {
    if (!(parseTruthy(op.isSuperTestAccount) && parseTruthy(op.isTestAccount))) {
      throw new HttpsError('failed-precondition', 'Operatör hesabı aktif değil');
    }
  }
  return op;
}

function isOpenForOperatorRequests(job: Record<string, unknown>): boolean {
  const status = String(job.status ?? '').trim().toLowerCase();
  const ds = String(job.discoveryStatus ?? '').trim().toLowerCase();
  return OPEN_DISCOVERY_PARENT_STATUSES.has(status) || OPEN_DISCOVERY_STATUSES.has(ds);
}

/** Operatör keşif talebine kabul isteği gönderir (fiyat/teklif değildir). */
export const submitDiscoveryOperatorRequest = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli');

  const jobId = String(request.data?.jobId ?? '').trim();
  if (!jobId) throw new HttpsError('invalid-argument', 'jobId gerekli');

  const op = await assertDiscoveryOperator(uid);
  if (op.canSubmitDiscoveryRequests === false) {
    throw new HttpsError('permission-denied', 'Keşif kabul isteği gönderme yetkiniz yok');
  }

  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı');
  const job = jobSnap.data() as Record<string, unknown>;

  if (job.cleanzaManaged === true) {
    throw new HttpsError('failed-precondition', 'Bu iş Cleanza tarafından yürütülüyor');
  }

  if (!isOpenForOperatorRequests(job)) {
    throw new HttpsError('failed-precondition', 'Bu keşif talebi artık kabul isteği almıyor');
  }
  if (
    !parseTruthy(job.visibleToDiscoveryOperators) &&
    !parseTruthy(job.visibleToDiscoveryProviders)
  ) {
    throw new HttpsError('failed-precondition', 'Keşif talebi operatörlere kapalı');
  }

  const isTestJob =
    job.isTestData === true && String(job.testRunId ?? '').trim().length > 0;
  const isSuperOp =
    parseTruthy(op.isSuperTestAccount) && parseTruthy(op.isTestAccount);
  const jobTestRunId = String(job.testRunId ?? '').trim();
  const userRunId = String(op.activeSuperTestRunId ?? '').trim();
  const persona = String(op.activeTestPersona ?? '').trim().toLowerCase();
  const customerActorKey = String(job.customerActorKey ?? '').trim();
  const superTestSameUidAllowed =
    isTestJob &&
    isSuperOp &&
    persona === 'discovery_operator' &&
    jobTestRunId.length > 0 &&
    userRunId === jobTestRunId &&
    customerActorKey === 'supertest:customer' &&
    parseTruthy(job.visibleToDiscoveryOperators);

  const jobCustomerId = String(job.customerId ?? '');
  if (
    (jobCustomerId === uid || (await separateBuyerOwnerUid(jobCustomerId)) === uid) &&
    !superTestSameUidAllowed
  ) {
    throw new HttpsError('permission-denied', 'Kendi işinize kabul isteği gönderemezsiniz');
  }

  const operatorCity = String(op.city ?? '').trim();
  const jobCity = String(job.city ?? '').trim();
  if (
    !superTestSameUidAllowed &&
    operatorCity &&
    jobCity &&
    operatorCity.toLowerCase() !== jobCity.toLowerCase()
  ) {
    throw new HttpsError('failed-precondition', 'Bu keşif talebi şehrinizde değil');
  }

  // Çift istek engeli: Super Test'te actor key; üretimde operatorId (doc id).
  const operatorActorKey = isTestJob
    ? 'supertest:discovery_operator'
    : 'discovery_operator';
  if (isTestJob) {
    const existingByActor = await jobRef
      .collection('discoveryOperatorRequests')
      .where('operatorActorKey', '==', operatorActorKey)
      .limit(5)
      .get();
    const pendingDup = existingByActor.docs.find((d) => {
      const st = String((d.data() as Record<string, unknown>).status ?? '');
      return st === 'pending_customer_selection' || st === 'selected_pending_payment';
    });
    if (pendingDup) {
      throw new HttpsError(
        'already-exists',
        'Bu iş için kabul isteğiniz zaten gönderildi.',
      );
    }
  }

  const existing = await jobRef.collection('discoveryOperatorRequests').doc(uid).get();
  if (existing.exists) {
    const st = String((existing.data() as Record<string, unknown>).status ?? '');
    if (st === 'pending_customer_selection' || st === 'selected_pending_payment') {
      throw new HttpsError(
        'already-exists',
        'Bu iş için kabul isteğiniz zaten gönderildi.',
      );
    }
  }

  const operatorName = String(
    op.publicDisplayName ?? op.displayName ?? op.fullName ?? op.name ?? 'Saha Keşif Operatörü',
  ).trim();
  const tier = String(job.discoveryTier ?? 'standard');
  const pricing = job.discoveryPricing as Record<string, unknown> | undefined;
  const pricingComputed = computeDiscoveryPricing(tier as 'basic' | 'standard' | 'complex');
  const operatorBaseAmount =
    typeof pricing?.operatorBaseAmount === 'number'
      ? pricing.operatorBaseAmount
      : pricingComputed.operatorBaseAmount;
  const customerTotal =
    typeof pricing?.customerTotal === 'number'
      ? pricing.customerTotal
      : typeof job.discoveryCustomerTotal === 'number'
        ? job.discoveryCustomerTotal
        : pricingComputed.customerTotal;

  const customerId = String(job.customerId ?? job.userId ?? '').trim();
  const testRunId = jobTestRunId || null;
  const operatorProfileSnapshot = {
    displayName: operatorName,
    city: operatorCity || null,
    rating: typeof op.rating === 'number' ? op.rating : null,
    completedDiscoveryCount:
      typeof op.completedDiscoveryCount === 'number' ? op.completedDiscoveryCount : 0,
    photoUrl: op.photoUrl ?? op.profilePhotoUrl ?? null,
  };

  const requestRef = jobRef.collection('discoveryOperatorRequests').doc(uid);
  await requestRef.set({
    requestId: uid,
    jobId,
    customerId,
    customerActorKey: String(job.customerActorKey ?? '') || null,
    operatorId: uid,
    operatorActorKey,
    operatorName,
    operatorProfileSnapshot,
    operatorEmail: String(op.email ?? '').trim() || null,
    operatorCity,
    operatorRating: typeof op.rating === 'number' ? op.rating : null,
    operatorCompletedDiscoveryCount:
      typeof op.completedDiscoveryCount === 'number' ? op.completedDiscoveryCount : 0,
    operatorBaseAmount,
    discoveryTier: tier,
    discoveryTierLabel: job.discoveryTierLabel ?? null,
    customerTotal,
    status: 'pending_customer_selection',
    ...(isTestJob
      ? {
          isTestData: true,
          testRunId,
          testActorPersona: 'discovery_operator',
          testActorKey: 'supertest:discovery_operator',
        }
      : {}),
    createdAt: adminFieldValue().serverTimestamp(),
    updatedAt: adminFieldValue().serverTimestamp(),
  });

  const allRequests = await jobRef.collection('discoveryOperatorRequests').get();
  const pendingCount = allRequests.docs.filter((d) => {
    const st = String((d.data() as Record<string, unknown>).status ?? '');
    return st === 'pending_customer_selection' || st === 'selected_pending_payment';
  }).length;

  await jobRef.update({
    discoveryRequestCount: pendingCount,
    discoveryStatus: 'operator_requests_received',
    updatedAt: adminFieldValue().serverTimestamp(),
  });

  if (customerId) {
    await createNotificationForUser(customerId, 'offerReceived', {
      relatedJobId: jobId,
      title: 'Yeni keşif operatörü isteği',
      body: 'Keşif talebiniz için bir operatör kabul isteği gönderdi.',
      actionRoute: '/job_detail',
    }).catch((e) => console.error('DISCOVERY_REQUEST_NOTIFY_FAILED', e));
  }

  console.log('DISCOVERY_OPERATOR_REQUEST_SUBMITTED', {
    jobId,
    operatorId: uid,
    pendingCount,
  });
  return { ok: true, jobId, requestId: uid, discoveryRequestCount: pendingCount };
});

/** Müşteri bir keşif operatörünü seçer; ödeme ekranına yönlendirilir. */
export const selectDiscoveryOperator = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli');

  const jobId = String(request.data?.jobId ?? '').trim();
  const operatorId = String(request.data?.operatorId ?? '').trim();
  if (!jobId || !operatorId) {
    throw new HttpsError('invalid-argument', 'jobId ve operatorId gerekli');
  }

  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı');
  const job = jobSnap.data() as Record<string, unknown>;

  const customerId = String(job.customerId ?? job.userId ?? '');
  if (customerId !== uid) {
    throw new HttpsError('permission-denied', 'Bu işlem yalnızca müşteri içindir');
  }

  const status = String(job.status ?? '');
  if (status !== 'discovery_request_open' && status !== 'discovery_payment_pending') {
    throw new HttpsError('failed-precondition', 'Operatör seçimi bu aşamada yapılamaz');
  }

  const requestRef = jobRef.collection('discoveryOperatorRequests').doc(operatorId);
  const reqSnap = await requestRef.get();
  if (!reqSnap.exists) {
    throw new HttpsError('not-found', 'Operatör kabul isteği bulunamadı');
  }
  const reqData = reqSnap.data() as Record<string, unknown>;
  const operatorName = String(reqData.operatorName ?? 'Saha Keşif Operatörü');

  const batch = db().batch();

  batch.update(requestRef, {
    status: 'selected_pending_payment',
    selectedAt: adminFieldValue().serverTimestamp(),
    updatedAt: adminFieldValue().serverTimestamp(),
  });

  const allRequests = await jobRef.collection('discoveryOperatorRequests').get();
  for (const doc of allRequests.docs) {
    if (doc.id !== operatorId) {
      batch.update(doc.ref, {
        status: 'not_selected',
        updatedAt: adminFieldValue().serverTimestamp(),
      });
    }
  }

  batch.update(jobRef, {
    selectedDiscoveryOperatorId: operatorId,
    selectedDiscoveryOperatorRequestId: operatorId,
    selectedDiscoveryOperatorName: operatorName,
    selectedDiscoveryOperatorActorKey:
      String(reqData.operatorActorKey ?? '').trim() ||
      (job.isTestData === true ? 'supertest:discovery_operator' : null),
    status: 'discovery_payment_pending',
    discoveryStatus: 'operator_selected_payment_pending',
    visibleToDiscoveryOperators: false,
    paymentStatus: 'pending',
    updatedAt: adminFieldValue().serverTimestamp(),
    lastStatusAt: adminFieldValue().serverTimestamp(),
  });

  await batch.commit();

  console.log('DISCOVERY_OPERATOR_SELECTED', { jobId, operatorId });
  return { ok: true, jobId, operatorId, status: 'discovery_payment_pending' };
});

/** Operatör keşif iş akışı adımını ilerletir. */
export const advanceDiscoveryWorkflow = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli');

  const jobId = String(request.data?.jobId ?? '').trim();
  const step = String(request.data?.step ?? '').trim();
  if (!jobId || !step) {
    throw new HttpsError('invalid-argument', 'jobId ve step gerekli');
  }

  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı');
  const job = jobSnap.data() as Record<string, unknown>;

  const assignedId = String(job.assignedDiscoveryOperatorId ?? '').trim();
  if (assignedId !== uid) {
    throw new HttpsError('permission-denied', 'Bu keşif görevi size atanmamış');
  }

  const isTestData =
    job.isTestData === true ||
    job.isMockPayment === true ||
    String(job.testRunId ?? '').trim().length > 0;

  // Super Test isolation: active run id must match when both sides are set.
  if (isTestData) {
    const jobRun = String(job.testRunId ?? '').trim();
    const userSnap = await db().collection('users').doc(uid).get();
    const user = (userSnap.data() ?? {}) as Record<string, unknown>;
    const activeRun = String(
      user.activeSuperTestRunId ?? user.activeTestRunId ?? '',
    ).trim();
    if (
      jobRun &&
      activeRun &&
      jobRun !== activeRun &&
      user.isSuperTestAccount === true
    ) {
      throw new HttpsError(
        'failed-precondition',
        'Bu test kaydı aktif test çalıştırmasına ait değil.',
        { code: 'TEST_RUN_MISMATCH', jobRun, activeRun },
      );
    }
    if (job.discoveryPaymentPaid !== true && job.isPaid !== true) {
      const paymentStatus = String(job.paymentStatus ?? '').toLowerCase();
      if (paymentStatus !== 'mock_paid' && paymentStatus !== 'paid') {
        throw new HttpsError(
          'failed-precondition',
          'Keşif ödemesi tamamlanmadan göreve başlanamaz.',
        );
      }
    }
  }

  // Travel / form steps require discovery task agreement acceptance.
  if (
    step === 'on_the_way' ||
    step === 'arrived' ||
    step === 'started' ||
    step === 'forms_saved'
  ) {
    await assertLegalRequirements({
      uid,
      actionKey: LegalProtectedAction.discoveryAccept,
      isTestData,
      scope: {
        jobId,
        discoveryRequestId: jobId,
        projectId: jobId,
      },
    });
  }

  const currentStatus = String(job.status ?? '').trim();
  const workflow = (job.workflow as Record<string, unknown>) ?? {};

  // Idempotent no-op when already at target status.
  if (isDiscoveryAdvanceIdempotent(step, currentStatus)) {
    console.log('DISCOVERY_WORKFLOW_IDEMPOTENT', { jobId, step, operatorId: uid });
    return { ok: true, jobId, step, idempotent: true };
  }

  if (!isDiscoveryAdvanceAllowed(step, currentStatus)) {
    throw new HttpsError(
      'failed-precondition',
      'Bu adım henüz kullanılamıyor. Önce mevcut adımı tamamlayın.',
      { code: 'DISCOVERY_STEP_OUT_OF_ORDER', currentStatus, step },
    );
  }

  const updates: Record<string, unknown> = {
    updatedAt: adminFieldValue().serverTimestamp(),
    lastStatusAt: adminFieldValue().serverTimestamp(),
  };
  const workflowUpdates: Record<string, unknown> = { ...workflow };

  switch (step) {
    case 'on_the_way':
      updates.status = 'discovery_operator_on_the_way';
      updates.discoveryStatus = 'operator_on_the_way';
      updates.departedAt = adminFieldValue().serverTimestamp();
      workflowUpdates.discoveryOnTheWayAt = adminFieldValue().serverTimestamp();
      workflowUpdates.departedAt = adminFieldValue().serverTimestamp();
      break;
    case 'arrived':
      updates.status = 'discovery_operator_arrived';
      updates.discoveryStatus = 'operator_arrived';
      updates.arrivedAt = adminFieldValue().serverTimestamp();
      workflowUpdates.discoveryArrivedAt = adminFieldValue().serverTimestamp();
      workflowUpdates.arrivedAt = adminFieldValue().serverTimestamp();
      break;
    case 'started':
      updates.status = 'discovery_in_progress';
      updates.discoveryStatus = 'form_in_progress';
      updates.discoveryStartedAt = adminFieldValue().serverTimestamp();
      workflowUpdates.discoveryStartedAt = adminFieldValue().serverTimestamp();
      break;
    case 'forms_saved':
      updates.discoveryStatus = 'forms_saved';
      workflowUpdates.discoveryFormsSavedAt = adminFieldValue().serverTimestamp();
      if (request.data?.formData) {
        updates.discoveryReportDraft = request.data.formData;
        updates.discoveryDraft = request.data.formData;
      }
      break;
    case 'media_added':
      updates.discoveryStatus = 'media_added';
      workflowUpdates.discoveryMediaAddedAt = adminFieldValue().serverTimestamp();
      break;
    case 'measurements_saved':
      updates.discoveryStatus = 'measurements_saved';
      workflowUpdates.discoveryMeasurementsSavedAt = adminFieldValue().serverTimestamp();
      if (request.data?.measurements) {
        updates.discoveryMeasurements = request.data.measurements;
      }
      break;
    default:
      throw new HttpsError('invalid-argument', 'Geçersiz adım');
  }

  updates.workflow = workflowUpdates;
  await jobRef.update(updates);
  console.log('DISCOVERY_WORKFLOW_ADVANCED', { jobId, step, operatorId: uid });
  return { ok: true, jobId, step };
});

/** Takılmış keşif işlerini onar (admin/test). */
export const repairStuckDiscoveryJobs = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli');

  const jobId = String(request.data?.jobId ?? '').trim();
  if (!jobId) throw new HttpsError('invalid-argument', 'jobId gerekli');

  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı');
  const job = jobSnap.data() as Record<string, unknown>;

  const repairs: string[] = [];
  const selectedId = String(job.selectedDiscoveryOperatorId ?? '').trim();
  const assignedId = String(job.assignedDiscoveryOperatorId ?? '').trim();
  const paymentStatus = String(job.paymentStatus ?? '').toLowerCase();
  const status = String(job.status ?? '');

  // Ödeme alındı ama operatör atanmamış.
  if (
    (paymentStatus === 'mock_paid' || paymentStatus === 'paid') &&
    selectedId &&
    !assignedId
  ) {
    const operatorName = String(job.selectedDiscoveryOperatorName ?? 'Operatör');
    await jobRef.update({
      status: 'discovery_paid_assigned',
      discoveryStatus: 'operator_assigned_payment_received',
      assignedDiscoveryOperatorId: selectedId,
      assignedDiscoveryOperatorName: operatorName,
      discoveryOperatorId: selectedId,
      discoveryAssignedAt: adminFieldValue().serverTimestamp(),
      updatedAt: adminFieldValue().serverTimestamp(),
    });
    const lockPayload = {
      activeDiscoveryJobId: jobId,
      isLockedByDiscoveryJob: true,
      activeJobId: jobId,
      isLockedByActiveJob: true,
      lockReason: 'active_discovery_task',
      updatedAt: adminFieldValue().serverTimestamp(),
    };
    await db().collection('users').doc(selectedId).set(lockPayload, { merge: true });
    await db().collection('providers').doc(selectedId).set(lockPayload, { merge: true });
    repairs.push('assigned_operator_from_selection');
  }

  // Operatör atanmış ama kilit yok.
  const effectiveAssigned = String(
    (await jobRef.get()).data()?.assignedDiscoveryOperatorId ?? (assignedId || selectedId),
  ).trim();
  if (effectiveAssigned) {
    const opSnap = await db().collection('users').doc(effectiveAssigned).get();
    const op = (opSnap.data() ?? {}) as Record<string, unknown>;
    if (op.activeDiscoveryJobId !== jobId) {
      await db().collection('users').doc(effectiveAssigned).set(
        {
          activeDiscoveryJobId: jobId,
          isLockedByDiscoveryJob: true,
          activeJobId: jobId,
          isLockedByActiveJob: true,
          lockReason: 'active_discovery_task',
          updatedAt: adminFieldValue().serverTimestamp(),
        },
        { merge: true },
      );
      repairs.push('operator_lock_restored');
    }
  }

  // Yanlış durum: seçilmiş operatör var, ödeme bekliyor.
  if (selectedId && status === 'discovery_request_open') {
    await jobRef.update({
      status: 'discovery_payment_pending',
      discoveryStatus: 'operator_selected_payment_pending',
      paymentStatus: 'pending',
      updatedAt: adminFieldValue().serverTimestamp(),
    });
    repairs.push('status_fixed_to_payment_pending');
  }

  // Test-only: açık keşif talebi alanlarını kanonikleştir (istek uydurma yok).
  const isTest =
    job.isTestData === true && String(job.testRunId ?? '').trim().length > 0;
  // Never for "Cleanza Halletsin" jobs: this repair would re-open them to operators.
  if (
    isTest &&
    job.cleanzaManaged !== true &&
    (job.requiresDiscovery === true || job.discoveryRequired === true)
  ) {
    const patch: Record<string, unknown> = {};
    const curStatus = String(job.status ?? '');
    const openLike =
      !selectedId &&
      !assignedId &&
      (curStatus === 'discovery_required' ||
        curStatus === 'waiting_operator_requests' ||
        curStatus === 'open' ||
        curStatus === 'discovery_request_open' ||
        curStatus === '');
    if (openLike && curStatus !== 'discovery_request_open') {
      patch.status = 'discovery_request_open';
      repairs.push('status_canonical_discovery_request_open');
    }
    const ds = String(job.discoveryStatus ?? '');
    if (
      openLike &&
      ds !== 'waiting_operator_requests' &&
      ds !== 'operator_requests_received'
    ) {
      patch.discoveryStatus = 'waiting_operator_requests';
      repairs.push('discoveryStatus_canonical_waiting_operator_requests');
    }
    if (job.visibleToDiscoveryOperators !== true) {
      patch.visibleToDiscoveryOperators = true;
      patch.visibleToDiscoveryProviders = true;
      repairs.push('visibleToDiscoveryOperators_true');
    }
    if (job.visibleToNormalProviders === true && openLike) {
      patch.visibleToNormalProviders = false;
      repairs.push('visibleToNormalProviders_false');
    }
    if (job.fulfillmentModel !== 'discovery_project' && openLike) {
      patch.fulfillmentModel = 'discovery_project';
      repairs.push('fulfillmentModel_discovery_project');
    }
    if (job.isProjectParent !== true && openLike) {
      patch.isProjectParent = true;
      repairs.push('isProjectParent_true');
    }
    if (Object.keys(patch).length > 0) {
      patch.updatedAt = adminFieldValue().serverTimestamp();
      await jobRef.update(patch);
    }

    // Request count senkronu (mevcut isteklere göre; yeni istek uydurulmaz).
    const reqs = await jobRef.collection('discoveryOperatorRequests').get();
    const pendingCount = reqs.docs.filter((d) => {
      const st = String((d.data() as Record<string, unknown>).status ?? '');
      return st === 'pending_customer_selection' || st === 'selected_pending_payment';
    }).length;
    const customerId = String(job.customerId ?? '').trim();
    const testRunId = String(job.testRunId ?? '').trim();
    if (pendingCount > 0) {
      const latest = (await jobRef.get()).data() as Record<string, unknown>;
      if (Number(latest.discoveryRequestCount ?? 0) !== pendingCount) {
        await jobRef.update({
          discoveryRequestCount: pendingCount,
          discoveryStatus: 'operator_requests_received',
          updatedAt: adminFieldValue().serverTimestamp(),
        });
        repairs.push(`discoveryRequestCount_synced_${pendingCount}`);
      }

      // Eksik müşteri bildirimi (yalnızca mevcut istekler için; yeni istek uydurulmaz).
      if (customerId) {
        try {
          const top = await db()
            .collection('notifications')
            .where('userId', '==', customerId)
            .where('relatedJobId', '==', jobId)
            .where('type', '==', 'discovery_operator_request')
            .limit(1)
            .get();
          if (top.empty) {
            const firstReq = reqs.docs[0];
            await createNotificationForUser(customerId, 'offerReceived', {
              relatedJobId: jobId,
              title: 'Yeni keşif operatörü isteği',
              body: 'Keşif talebiniz için bir operatör kabul isteği gönderdi.',
              actionRoute: '/job_detail',
            });
            repairs.push('customer_notification_restored');
          }
        } catch (e) {
          console.error('DISCOVERY_REPAIR_NOTIFY_FAILED', e);
        }
      }
    }

    // activeSuperTestRunId eksikse job.testRunId ile onar.
    if (customerId && testRunId) {
      const userSnap = await db().collection('users').doc(customerId).get();
      const user = (userSnap.data() ?? {}) as Record<string, unknown>;
      if (
        parseTruthy(user.isSuperTestAccount) &&
        String(user.activeSuperTestRunId ?? '').trim() !== testRunId
      ) {
        await db().collection('users').doc(customerId).set(
          {
            activeSuperTestRunId: testRunId,
            activeSuperTestParentJobId: jobId,
            updatedAt: adminFieldValue().serverTimestamp(),
          },
          { merge: true },
        );
        repairs.push('activeSuperTestRunId_restored');
      }
    }
  }

  console.log('DISCOVERY_REPAIR_COMPLETED', { jobId, repairs });
  return { ok: true, jobId, repairs };
});
