import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { isSimpleTestEmail } from '../test_accounts/panel_admin_auth';
import { createNotificationForUser } from '../notifications/notification_engine';
import { isProductInstallJob } from '../marketplace/product_order_core';
import { markProductOrderPaid } from '../marketplace/product_orders';
import {
  assertLegalRequirements,
  LegalProtectedAction,
} from '../legal/legal_acceptance_assert';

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

  if (!customerMayMockPay({ isTestAccount, jobIsTestData: jobData.isTestData === true })) {
    throw new HttpsError(
      'permission-denied',
      'Test ödemesi yalnızca test hesaplarının test işlerinde kullanılabilir',
    );
  }
}

/**
 * Müşterinin kendi işini test ödemesiyle "ödendi" sayabilmesi için iki koşul
 * birlikte gerekir: hesap test hesabı olmalı VE iş, oluşturulurken sunucunun
 * test verisi diye işaretlediği bir iş olmalı. Yalnız hesap işaretine bakmak
 * yetmiyordu: gerçek bir işi olan biri hesabını sonradan test hesabı gösterip
 * o işi para ödemeden ödenmiş sayabiliyordu.
 */
export function customerMayMockPay(params: {
  isTestAccount: boolean;
  jobIsTestData: boolean;
}): boolean {
  return params.isTestAccount && params.jobIsTestData;
}

export const markMockPaymentReceived = onCall(async (request) => {
  // Giriş, iş kaydına bakmadan önce: aksi halde girişsiz biri "iş bulunamadı"
  // ile "yetkiniz yok" farkından iş kimliklerinin varlığını öğrenebilir.
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli');
  }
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

  const uid = request.auth!.uid;
  const isTestData =
    job.isTestData === true ||
    job.isMockPayment === true ||
    String(job.testRunId ?? '').trim().length > 0;

  const status = String(job.status ?? '').trim();
  const isDiscoveryPayment = status === 'discovery_payment_pending';

  if (!isDiscoveryPayment && status !== 'payment_pending') {
    throw new HttpsError(
      'failed-precondition',
      'Test ödemesi yalnızca ödeme bekleyen işler için kullanılabilir',
    );
  }

  const paymentActionKey = isDiscoveryPayment
    ? LegalProtectedAction.customerDiscoveryPayment
    : LegalProtectedAction.customerPaymentInitiate;

  await assertLegalRequirements({
    uid,
    actionKey: paymentActionKey,
    isTestData,
    scope: {
      jobId,
      offerId: String(job.acceptedOfferId ?? '').trim() || undefined,
      paymentId: jobId,
      discoveryRequestId: isDiscoveryPayment ? jobId : undefined,
    },
  });

  const paymentStatus = String(job.paymentStatus ?? '').trim().toLowerCase();
  const allowedPaymentStatuses = ['pending', 'not_paid', 'not_started', 'odeme_alinmadi'];
  if (!allowedPaymentStatuses.includes(paymentStatus)) {
    throw new HttpsError(
      'failed-precondition',
      'Test ödemesi yalnızca bekleyen ödeme durumunda kullanılabilir',
    );
  }

  if (isDiscoveryPayment) {
    const selectedOperatorId = String(job.selectedDiscoveryOperatorId ?? '').trim();
    if (!selectedOperatorId) {
      throw new HttpsError(
        'failed-precondition',
        'Ödeme için önce keşif operatörü seçmelisiniz',
      );
    }
    const operatorName = String(job.selectedDiscoveryOperatorName ?? 'Saha Keşif Operatörü').trim();

    await jobRef.update({
      status: 'discovery_paid_assigned',
      paymentStatus: 'mock_paid',
      paymentProvider: 'mock',
      isMockPayment: true,
      mockPaymentConfirmedAt: adminFieldValue().serverTimestamp(),
      discoveryStatus: 'operator_assigned_payment_received',
      discoveryPaymentPaid: true,
      assignedDiscoveryOperatorId: selectedOperatorId,
      assignedDiscoveryOperatorName: operatorName,
      discoveryOperatorId: selectedOperatorId,
      discoveryAssignedAt: adminFieldValue().serverTimestamp(),
      paymentStage: 'inProgress',
      visibleToDiscoveryProviders: false,
      visibleToDiscoveryOperators: false,
      addressLocked: false,
      fullAddressHidden: false,
      addressHiddenUntilPayment: false,
      isPaid: true,
      paidAt: adminFieldValue().serverTimestamp(),
      updatedAt: adminFieldValue().serverTimestamp(),
      lastStatusAt: adminFieldValue().serverTimestamp(),
    });

    const lockPayload = {
      activeDiscoveryJobId: jobId,
      isLockedByDiscoveryJob: true,
      activeJobId: jobId,
      isLockedByActiveJob: true,
      lockReason: 'active_discovery_task',
      updatedAt: adminFieldValue().serverTimestamp(),
    };
    await db().collection('users').doc(selectedOperatorId).set(lockPayload, { merge: true });
    await db().collection('providers').doc(selectedOperatorId).set(lockPayload, { merge: true });

    const requestRef = jobRef.collection('discoveryOperatorRequests').doc(selectedOperatorId);
    const reqSnap = await requestRef.get();
    if (reqSnap.exists) {
      await requestRef.update({
        status: 'accepted_paid_assigned',
        paidAt: adminFieldValue().serverTimestamp(),
        assignedAt: adminFieldValue().serverTimestamp(),
        updatedAt: adminFieldValue().serverTimestamp(),
      });
    }

    await createNotificationForUser(selectedOperatorId, 'jobStatusChanged', {
      relatedJobId: jobId,
      title: 'Yeni saha keşif göreviniz var',
      body: 'Keşif ödemesi alındı. Saha keşif göreviniz başladı.',
      actionRoute: '/provider_home',
    }).catch((error) => {
      console.error('DISCOVERY_PAYMENT_NOTIFY_FAILED', { jobId, selectedOperatorId, error });
    });

    console.log('DISCOVERY_MOCK_PAYMENT_CONFIRMED', { jobId, selectedOperatorId });
    return {
      ok: true,
      jobId,
      status: 'discovery_paid_assigned',
      paymentStatus: 'mock_paid',
    };
  }

  // Ürün + montaj siparişi: tek-aktif-iş kilidi konmaz (satıcının birçok
  // siparişi olur); ödeme geçişi ve satıcı bildirimi sipariş modülünde.
  if (isProductInstallJob(job)) {
    // Gerçek (test olmayan) ürün siparişi test ödemesiyle "ödendi" sayılamaz:
    // satıcı parası alınmamış bir ürünü takmaya gider. Yönetici dahil.
    if (job.isTestData !== true) {
      throw new HttpsError('permission-denied', 'Ürün siparişinde test ödemesi yalnız test siparişlerinde kullanılabilir.');
    }
    const outcome = await markProductOrderPaid({ jobId, mock: true });
    if (outcome === 'cancelled') {
      throw new HttpsError('failed-precondition', 'Sipariş iptal edilmiş.');
    }
    await jobRef.set(
      {
        paymentProvider: 'mock',
        isMockPayment: true,
        mockPaymentConfirmedAt: adminFieldValue().serverTimestamp(),
      },
      { merge: true },
    );
    console.log('MOCK_PAYMENT_CONFIRMED_PRODUCT_ORDER', { jobId, outcome });
    return { ok: true, jobId, status: 'payment_received', paymentStatus: 'mock_paid' };
  }

  const acceptedOfferId = String(
    job.acceptedDiscoveryOfferId ?? job.acceptedOfferId ?? '',
  ).trim();
  const acceptedProviderId = String(
    job.acceptedDiscoveryProviderId ?? job.acceptedProviderId ?? job.providerId ?? '',
  ).trim();
  if (!acceptedOfferId || !acceptedProviderId) {
    throw new HttpsError('failed-precondition', 'Kabul edilmiş teklif veya usta bulunamadı');
  }

  {
    const addressPatch: Record<string, unknown> = {};
    const parentId = String(job.parentDiscoveryJobId ?? '').trim();
    const missingFull =
      !String(job.fullAddress ?? '').trim() &&
      !String(job.addressLine ?? '').trim();
    if (parentId && missingFull) {
      const parentSnap = await db().collection('jobs').doc(parentId).get();
      if (parentSnap.exists) {
        const parent = parentSnap.data() as Record<string, unknown>;
        if (parent.fullAddress != null) addressPatch.fullAddress = parent.fullAddress;
        if (parent.addressLine != null) addressPatch.addressLine = parent.addressLine;
        if (parent.addressNote != null) addressPatch.addressNote = parent.addressNote;
        if (parent.privateLocation != null) {
          addressPatch.privateLocation = parent.privateLocation;
        }
        if (parent.location != null) addressPatch.location = parent.location;
        if (parent.lat != null) addressPatch.lat = parent.lat;
        if (parent.lng != null) addressPatch.lng = parent.lng;
        if (parent.latitude != null) addressPatch.latitude = parent.latitude;
        if (parent.longitude != null) addressPatch.longitude = parent.longitude;
        // Synthesize fullAddress when parent only has locality / location.
        const composed = [
          parent.neighborhood,
          parent.district,
          parent.city,
        ]
          .map((v) => String(v ?? '').trim())
          .filter(Boolean)
          .join(', ');
        const resolved =
          String(
            addressPatch.fullAddress ??
              parent.fullAddress ??
              parent.addressLine ??
              parent.privateLocation ??
              parent.location ??
              composed ??
              '',
          ).trim();
        if (resolved) {
          if (!String(addressPatch.fullAddress ?? '').trim()) {
            addressPatch.fullAddress = resolved;
          }
          if (!String(addressPatch.addressLine ?? '').trim()) {
            addressPatch.addressLine = resolved;
          }
        }
      }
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
      ...addressPatch,
    });
  }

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
