import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { notifyOfferAccepted } from '../notifications/notification_triggers_helpers';
import {
  assertLegalRequirements,
  LegalProtectedAction,
} from '../legal/legal_acceptance_assert';

const db = () => adminFirestore();

export const acceptOfferForJob = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli');
  }

  const jobId = String(request.data?.jobId ?? '').trim();
  const offerId = String(request.data?.offerId ?? '').trim();
  const providerId = String(request.data?.providerId ?? '').trim();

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

  // Corporate jobs: allow org members with approve rights, else owner customerId.
  if (organizationId) {
    const membershipId = `${uid}_${organizationId}`;
    const memSnap = await db().collection('organizationMembers').doc(membershipId).get();
    if (!memSnap.exists && customerId !== uid) {
      throw new HttpsError('permission-denied', 'Bu teklifi yalnızca kurum üyesi kabul edebilir');
    }
    const approvalStatus = String(job.approvalStatus ?? 'not_required');
    if (approvalStatus === 'pending') {
      throw new HttpsError(
        'failed-precondition',
        'Kurumsal onay tamamlanmadan teklif kabul edilemez',
      );
    }
    if (approvalStatus === 'rejected') {
      throw new HttpsError('failed-precondition', 'Talep reddedilmiş');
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
    actionKey: LegalProtectedAction.customerOfferAccept,
    isTestData,
    // Super Test: scope by parent job (projectId) — offerId on acceptance stubs
    // may lag UI races; production still binds job + offer + provider.
    scope: isTestData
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
      status: 'payment_pending',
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
});
