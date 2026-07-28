/**
 * Phase 20 P1 — Server-authoritative provider offer submit with phone gate.
 */
import { FieldValue } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertLegalRequirements, LegalProtectedAction } from '../legal/legal_acceptance_assert';
import { calculateCleanzaPricing, pricingFieldsForFirestore } from '../pricing/cleanza_pricing';
import { assertUserRateLimit, RATE_LIMITS } from '../security/abuse_rate_limit';
import { observeAppCheckToken } from '../security/app_check_policy';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { assertProviderCanSubmitOffer, text } from '../identity/phone_verification_core';
import { isProjectDeskMarketplaceBlocked } from './project_desk_core';

const db = () => adminFirestore();

export async function submitProviderOfferHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'submitProviderOffer');
  const providerId = text(request.auth?.uid);
  if (!providerId) throw new HttpsError('unauthenticated', 'Giriş gerekli.');

  await assertUserRateLimit({
    subjectId: providerId,
    action: 'submitProviderOffer',
    ...RATE_LIMITS.submitProviderOffer,
  });

  await assertProviderCanSubmitOffer(providerId, request.auth?.token?.phone_number as string | undefined);

  const jobId = text(request.data?.jobId);
  const price = Number(request.data?.price);
  const note = text(request.data?.note) || null;
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');
  if (!Number.isFinite(price) || price <= 0) {
    throw new HttpsError('invalid-argument', 'Geçerli bir teklif tutarı girin.');
  }

  await assertLegalRequirements({
    uid: providerId,
    actionKey: LegalProtectedAction.providerOfferSubmit,
    isTestData: Boolean(request.data?.testRunId),
  });

  const jobSnap = await db().collection('jobs').doc(jobId).get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  const job = jobSnap.data() as Record<string, unknown>;

  if (isProjectDeskMarketplaceBlocked(job) || text(job.status) === 'project_review_required') {
    throw new HttpsError(
      'failed-precondition',
      'Bu iş Cleanza Proje Masası incelemesindedir; teklif verilemez.',
    );
  }

  const assignedProvider = text(job.providerId);
  if (assignedProvider && assignedProvider !== providerId) {
    throw new HttpsError('failed-precondition', 'Bu işe zaten bir usta atanmış.');
  }

  const status = text(job.status);
  const offerStatus = text(job.offerStatus);
  const openStatuses = new Set(['open', 'waiting_offers', 'offer_received', 'discovery_request_open']);
  if (!openStatuses.has(status) && offerStatus !== 'waiting_offers' && offerStatus !== 'locked_until_discovery') {
    throw new HttpsError('failed-precondition', 'Bu iş artık teklif kabul etmiyor.');
  }

  const existing = await db().collection('offers')
    .where('jobId', '==', jobId)
    .where('providerId', '==', providerId)
    .where('status', '==', 'pending')
    .limit(1)
    .get();
  if (!existing.empty) {
    throw new HttpsError('already-exists', 'Bu iş için zaten bekleyen bir teklifiniz var.');
  }

  const providerSnap = await db().collection('users').doc(providerId).get();
  const provider = providerSnap.data() ?? {};
  const pricing = calculateCleanzaPricing(price);
  const customerId = text(job.customerId ?? job.userId);
  if (!customerId) throw new HttpsError('failed-precondition', 'İş müşteri bilgisi eksik.');

  const offerRef = db().collection('offers').doc();
  const publicFields = pricingFieldsForFirestore(pricing);
  await offerRef.set({
    jobId,
    providerId,
    customerId,
    providerName: text(provider.publicDisplayName ?? provider.displayName) || 'Usta',
    providerEmail: text(provider.email),
    price: pricing.providerAmount,
    note,
    status: 'pending',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    ...publicFields,
    ...(provider.isTestAccount === true ? { isTestAccount: true } : {}),
  });

  const nextOfferCount = Number(job.offerCount ?? 0) + 1;
  const jobUpdate: Record<string, unknown> = {
    offerCount: nextOfferCount,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (openStatuses.has(status)) {
    jobUpdate.status = 'offer_received';
    jobUpdate.offerStatus = 'offers_received';
  } else if (offerStatus === 'waiting_offers') {
    jobUpdate.offerStatus = 'offers_received';
  }
  await db().collection('jobs').doc(jobId).update(jobUpdate);

  return { ok: true, offerId: offerRef.id };
}

export const submitProviderOffer = onCall({ region: 'us-central1' }, submitProviderOfferHandler);
