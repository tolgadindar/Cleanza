/**
 * Phase 20 P1 — Server-authoritative provider offer submit with phone gate.
 */
import { FieldValue } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertLegalRequirements, LegalProtectedAction } from '../legal/legal_acceptance_assert';
import { calculateCleanzaPricing, pricingFieldsForCustomer } from '../pricing/cleanza_pricing';
import { assertUserRateLimit, RATE_LIMITS } from '../security/abuse_rate_limit';
import { observeAppCheckToken } from '../security/app_check_policy';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { separateBuyerOwnerUid } from '../identity/phone_identity_registry';
import { assertProviderCanSubmitOffer as assertPhoneVerifiedForOffer, text } from '../identity/phone_verification_core';
import { resolveServiceConfigOrFallback } from '../services/service_catalog';
import { isProjectDeskMarketplaceBlocked } from './project_desk_core';
import { assertCleanzaManagedAccess, assertProviderCanSubmitOffer } from './provider_offer_eligibility';

const db = () => adminFirestore();

/**
 * Yumuşak ekipman eşleştirme sinyali (katı filtre değil — ekipmansız usta
 * da teklif verebilir). Kategorinin requiredEquipment listesi boşsa her
 * zaman true. Teklif oluşturulduğu anda denormalize edilir (offer.providerEquipped)
 * — müşteri tarafında sıralama artışı + "Ekipmanlı" rozeti için kullanılır.
 */
export function resolveOfferEquipmentMatch(
  providerEquipment: unknown,
  job: Record<string, unknown>,
): boolean {
  const required = resolveServiceConfigOrFallback({
    categoryId: job.category,
    categoryName: job.category,
  }).requiredEquipment ?? [];
  if (required.length === 0) return true;
  const owned = Array.isArray(providerEquipment)
    ? providerEquipment.map((v) => String(v))
    : [];
  return required.every((item) => owned.includes(item));
}

export async function submitProviderOfferHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'submitProviderOffer');
  const providerId = text(request.auth?.uid);
  if (!providerId) throw new HttpsError('unauthenticated', 'Giriş gerekli.');

  await assertUserRateLimit({
    subjectId: providerId,
    action: 'submitProviderOffer',
    ...RATE_LIMITS.submitProviderOffer,
  });

  await assertPhoneVerifiedForOffer(providerId, request.auth?.token?.phone_number as string | undefined);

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

  const openStatuses = new Set(['open', 'waiting_offers', 'offer_received', 'discovery_request_open']);

  const providerSnap = await db().collection('users').doc(providerId).get();
  const provider = providerSnap.data() ?? {};
  const customerId = text(job.customerId ?? job.userId);
  if (!customerId) throw new HttpsError('failed-precondition', 'İş müşteri bilgisi eksik.');
  if ((await separateBuyerOwnerUid(customerId)) === providerId) {
    throw new HttpsError('failed-precondition', 'Kendi işinize teklif veremezsiniz.');
  }

  // Category / service-area / badge-trust / regulated-credential gate —
  // see provider_offer_eligibility.ts for what this covers and why it
  // exists (previously enforced only client-side).
  await assertProviderCanSubmitOffer({ providerId, provider, job });

  const pricing = calculateCleanzaPricing(price, undefined, {
    isEmergency: job.isEmergency === true,
  });
  const offerRef = db().collection('offers').doc();
  // Public offer doc is readable by any signed-in user (firestore.rules
  // `offers/{offerId}: allow read: if isSignedIn()`) — internal revenue
  // fields (cleanzaGrossRevenue, cleanzaNetAfterIyzico) must never land here;
  // onOfferCreated already mirrors the full breakdown into the staff-only
  // admin_financials/current subcollection via createOfferAdminFinancials.
  const publicFields = pricingFieldsForCustomer(pricing);
  const jobRef = db().collection('jobs').doc(jobId);

  // Duplicate-pending-offer check + offer create + job counters are done
  // inside one transaction so two concurrent submits from the same
  // provider/job can't both pass the "no pending offer yet" read before
  // either write lands (Firestore transactions retry on conflicting reads,
  // so only one of the concurrent calls can win).
  await db().runTransaction(async (tx) => {
    const jobSnapTx = await tx.get(jobRef);
    if (!jobSnapTx.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
    const jobTx = jobSnapTx.data() as Record<string, unknown>;
    // Staff may have invited a different usta since the read above.
    assertCleanzaManagedAccess(providerId, jobTx);

    const assignedProviderTx = text(jobTx.providerId);
    if (assignedProviderTx && assignedProviderTx !== providerId) {
      throw new HttpsError('failed-precondition', 'Bu işe zaten bir usta atanmış.');
    }
    const statusTx = text(jobTx.status);
    const offerStatusTx = text(jobTx.offerStatus);
    if (
      !openStatuses.has(statusTx) &&
      offerStatusTx !== 'waiting_offers' &&
      offerStatusTx !== 'locked_until_discovery'
    ) {
      throw new HttpsError('failed-precondition', 'Bu iş artık teklif kabul etmiyor.');
    }

    const existingTx = await tx.get(
      db().collection('offers')
        .where('jobId', '==', jobId)
        .where('providerId', '==', providerId)
        .where('status', '==', 'pending')
        .limit(1),
    );
    if (!existingTx.empty) {
      throw new HttpsError('already-exists', 'Bu iş için zaten bekleyen bir teklifiniz var.');
    }

    tx.set(offerRef, {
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
      providerEquipped: resolveOfferEquipmentMatch(provider.equipmentCapabilities, jobTx),
      ...(provider.isTestAccount === true ? { isTestAccount: true } : {}),
    });

    const jobUpdate: Record<string, unknown> = {
      offerCount: Number(jobTx.offerCount ?? 0) + 1,
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (openStatuses.has(statusTx)) {
      jobUpdate.status = 'offer_received';
      jobUpdate.offerStatus = 'offers_received';
    } else if (offerStatusTx === 'waiting_offers') {
      jobUpdate.offerStatus = 'offers_received';
    }
    tx.update(jobRef, jobUpdate);
  });

  return { ok: true, offerId: offerRef.id };
}

export const submitProviderOffer = onCall({ region: 'us-central1' }, submitProviderOfferHandler);
