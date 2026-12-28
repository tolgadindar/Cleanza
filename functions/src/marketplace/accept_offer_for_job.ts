import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { notifyOfferAccepted } from '../notifications/notification_triggers_helpers';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import {
  assertLegalRequirements,
  LegalProtectedAction,
} from '../legal/legal_acceptance_assert';
import {
  membershipCanAcceptOffer,
  ORG_ROLES,
  resolveOrgMembership,
} from './organization_membership';
import {
  assertPeriodicSpecialistEligible,
  assertPestProviderEligible,
  isAuthorizedInspection,
  isPeriodicJob,
  isPestJob,
} from './regulated_credentials';

const db = () => adminFirestore();

export const acceptOfferForJob = onCall(
  { secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli');
  }

  const jobId = String(request.data?.jobId ?? '').trim();
  const offerId = String(request.data?.offerId ?? '').trim();
  const providerId = String(request.data?.providerId ?? '').trim();
  const actorKey = String(request.data?.actorKey ?? '').trim();
  const actingRole = String(request.data?.actingRole ?? '').trim();

  if (!jobId || !offerId || !providerId) {
    throw new HttpsError('invalid-argument', 'jobId, offerId ve providerId gerekli');
  }

  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) {
    throw new HttpsError('not-found', 'İş bulunamadı');
  }

  const job = jobSnap.data() as Record<string, unknown>;
  const customerId = String(job.customerId ?? job.userId ?? '');
  const organizationId = String(job.organizationId ?? '').trim();
  const isCorporate = organizationId.length > 0;

  // Corporate jobs: org membership + offer-accept permission + approval gate.
  if (isCorporate) {
    const membership = await resolveOrgMembership(uid, organizationId, {
      preferredRoles: [
        ORG_ROLES.requester,
        ORG_ROLES.admin,
        ORG_ROLES.owner,
      ],
      actorKey: actorKey || undefined,
      actingRole: actingRole || ORG_ROLES.requester,
    });
    if (!membershipCanAcceptOffer(membership)) {
      throw new HttpsError(
        'permission-denied',
        'Bu teklifi kabul etme yetkiniz yok',
      );
    }
    if (
      actorKey === 'supertest:corporate_viewer' ||
      actorKey === 'supertest:corporate_finance' ||
      String(membership.role ?? '') === ORG_ROLES.viewer ||
      String(membership.role ?? '') === ORG_ROLES.finance
    ) {
      throw new HttpsError(
        'permission-denied',
        'Görüntüleyici/finans teklif seçemez',
      );
    }
    const approvalStatus = String(job.approvalStatus ?? 'not_required');
    if (approvalStatus !== 'approved' && approvalStatus !== 'not_required') {
      throw new HttpsError(
        'failed-precondition',
        'Kurumsal onay tamamlanmadan teklif kabul edilemez',
      );
    }
    if (job.budgetBlocked === true) {
      throw new HttpsError(
        'failed-precondition',
        'Bütçe engeli nedeniyle teklif kabul edilemez',
      );
    }
  } else if (customerId !== uid) {
    throw new HttpsError('permission-denied', 'Bu teklifi yalnızca iş sahibi kabul edebilir');
  }

  const isTestData =
    job.isTestData === true ||
    job.isMockPayment === true ||
    String(job.testRunId ?? '').trim().length > 0;

  await assertLegalRequirements({
    uid,
    actionKey: isCorporate
      ? LegalProtectedAction.corporateOfferAccept
      : LegalProtectedAction.customerOfferAccept,
    isTestData,
    testRunId: String(job.testRunId ?? '').trim(),
    scope: isCorporate
      ? {
          organizationId,
          jobId,
          offerId,
        }
      : isTestData
        ? { jobId }
        : { jobId, offerId, providerId },
  });

  const offerRef = db().collection('offers').doc(offerId);
  const offerSnap = await offerRef.get();
  if (!offerSnap.exists) {
    throw new HttpsError('not-found', 'Teklif bulunamadı');
  }

  const offer = offerSnap.data() as Record<string, unknown>;
  if (String(offer.jobId ?? '') !== jobId) {
    throw new HttpsError('failed-precondition', 'Teklif bu işe ait değil');
  }
  if (String(offer.providerId ?? '') !== providerId) {
    throw new HttpsError('failed-precondition', 'Teklif usta bilgisi eşleşmiyor');
  }

  // Phase 09: regulated credential gate before assignment path.
  if (isPestJob(job)) {
    await assertPestProviderEligible({ providerId, job });
  }
  if (isPeriodicJob(job) && isAuthorizedInspection(job)) {
    await assertPeriodicSpecialistEligible({ providerId, job });
  }

  const currentStatus = String(job.status ?? '').trim();
  const offerType = String(offer.offerType ?? '').trim();
  const isDiscoveryOffer = offerType === 'discovery';

  if (isDiscoveryOffer) {
    if (
      currentStatus !== 'discovery_required' &&
      currentStatus !== 'kesif_bekliyor'
    ) {
      throw new HttpsError(
        'failed-precondition',
        'Bu keşif teklifi artık kabul edilemez',
      );
    }
  } else if (
    currentStatus !== 'waiting_offers' &&
    currentStatus !== 'offer_received' &&
    currentStatus !== 'offer_submitted' &&
    currentStatus !== 'pending' &&
    currentStatus !== 'open' &&
    currentStatus !== 'ready_for_offers'
  ) {
    throw new HttpsError(
      'failed-precondition',
      'Bu iş için teklif kabul edilemez',
    );
  }

  const agreedPrice = typeof offer.price === 'number' ? offer.price : null;
  // Phase 14: server-side capacity and schedule validation before lock.
  const { assertOfferSchedulingCapacity } = await import('./scheduling_system');
  const schedulingValidation = await assertOfferSchedulingCapacity(
    providerId,
    { ...job, id: jobId },
    offer,
  );

  const batch = db().batch();

  const offersSnap = await db().collection('offers').where('jobId', '==', jobId).get();
  for (const doc of offersSnap.docs) {
    batch.update(doc.ref, {
      status: doc.id === offerId ? 'accepted' : 'not_selected',
      updatedAt: adminFieldValue().serverTimestamp(),
    });
  }

  if (isDiscoveryOffer) {
    batch.update(jobRef, {
      acceptedProviderId: providerId,
      acceptedDiscoveryProviderId: providerId,
      acceptedOfferId: offerId,
      acceptedDiscoveryOfferId: offerId,
      status: 'discovery_payment_pending',
      offerStatus: 'accepted',
      discoveryStatus: 'offer_accepted',
      paymentStage: 'cleanzaEscrow',
      paymentStatus: 'pending',
      isMockPayment: false,
      ...(agreedPrice != null ? { agreedPrice } : {}),
      addressLocked: true,
      fullAddressHidden: true,
      addressHiddenUntilPayment: true,
      lastStatusAt: adminFieldValue().serverTimestamp(),
      updatedAt: adminFieldValue().serverTimestamp(),
    });
  } else {
    batch.update(jobRef, {
      providerId,
      acceptedProviderId: providerId,
      acceptedOfferId: offerId,
      selectedOfferId: offerId,
      status: 'payment_pending',
      corporateStatus: isCorporate ? 'payment_required' : null,
      offerStatus: 'accepted',
      paymentStage: 'cleanzaEscrow',
      paymentStatus: 'pending',
      isMockPayment: false,
      ...(agreedPrice != null ? { agreedPrice } : {}),
      addressLocked: true,
      fullAddressHidden: true,
      addressHiddenUntilPayment: true,
      lastStatusAt: adminFieldValue().serverTimestamp(),
      updatedAt: adminFieldValue().serverTimestamp(),
    });
  }

  const lockPayload = {
    activeJobId: jobId,
    isLockedByActiveJob: true,
    lockReason: 'offer_accepted_payment_pending',
    lockedAt: adminFieldValue().serverTimestamp(),
    updatedAt: adminFieldValue().serverTimestamp(),
  };
  batch.set(db().collection('users').doc(providerId), lockPayload, { merge: true });
  batch.set(db().collection('providers').doc(providerId), lockPayload, { merge: true });
  batch.set(db().collection('job_scheduling').doc(jobId), {
    jobId,
    ...schedulingValidation.schedule,
    primaryProviderId: providerId,
    activeProviderId: providerId,
    activeSlot: 'primary',
    scheduleStatus: 'assigned',
    environment: isTestData ? 'sandbox' : 'live',
    isTestData,
    testRunId: String(job.testRunId ?? '').trim(),
    updatedAt: adminFieldValue().serverTimestamp(),
  }, { merge: true });

  await batch.commit();

  await notifyOfferAccepted({
    providerId,
    jobId,
    offerId,
  }).catch((error) => {
    console.error('ACCEPT_OFFER_NOTIFY_FAILED', { jobId, offerId, providerId, error });
  });

  console.log('ACCEPT_OFFER_SUCCESS', { jobId, offerId, providerId, customerId });
  return {
    success: true,
    jobId,
    status: 'payment_pending',
    paymentStatus: 'pending',
    acceptedOfferId: offerId,
    acceptedProviderId: providerId,
  };
},
);
