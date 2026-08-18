/**
 * Cleanza Ekibi (il bazlı, kullanıcının kişisel olarak seçip
 * users/{uid}.isCleanzaInternalTeam=true işaretlediği güvenilir ustalar) —
 * personel bu ustalara acil/büyük işleri, staff-belirlenmiş bir fiyatla,
 * normal teklif/pazarlık sürecini atlayarak doğrudan yönlendirebilir.
 *
 * Mevcut `acceptOfferForJob` (accept_offer_for_job.ts) ile aynı iş
 * durum-geçiş desenini mirror'lar (providerId/acceptedProviderId/
 * payment_pending), tek fark: gerçek rekabetçi bir teklif yerine, aynı
 * `calculateCleanzaPricing` komisyon zincirinden geçen tek bir "accepted"
 * offer dokümanı burada oluşturuluyor — komisyon/iyzico hesaplaması
 * normal işlerle birebir aynı kalır.
 */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { calculateCleanzaPricing, pricingFieldsForCustomer } from '../pricing/cleanza_pricing';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { assertStaffPermission, loadStaffContext, writeStaffAudit } from './staff_permissions';

const db = () => adminFirestore();

// acceptOfferForJob'un normal (keşif-dışı) dal guard'ıyla aynı durum kümesi
// — iş zaten kabul edilmiş/kilitlenmiş bir aşamadaysa yönlendirme yapılamaz.
const DISPATCHABLE_STATUSES = new Set([
  'waiting_offers',
  'offer_received',
  'offer_submitted',
  'pending',
  'open',
  'ready_for_offers',
]);

/**
 * Bir onaylı usta hesabını Cleanza Ekibi üyesi olarak işaretler/kaldırır.
 * `users/{uid}.isCleanzaInternalTeam`/`internalTeamProvince` alanları
 * firestore.rules'taki isStaffReviewer() izinli-alan listesinde YOK — bu
 * bilinçli: PII olmayan ama iş akışını doğrudan etkileyen bu alanı
 * doğrudan client yazımına açmak yerine, denetim kaydı bırakan bu callable
 * üzerinden değiştirilir (aynı desen: setProviderAccountStatus).
 */
export const setInternalTeamMembership = onCall(
  { region: 'us-central1' },
  async (request) => {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'emergency.reassign');

    const providerId = String(request.data?.providerId ?? '').trim();
    const isMember = request.data?.isMember === true;
    const province = String(request.data?.province ?? '').trim();

    if (!providerId) throw new HttpsError('invalid-argument', 'providerId gerekli.');
    if (isMember && !province) {
      throw new HttpsError('invalid-argument', 'İl seçimi gerekli.');
    }

    const providerRef = db().collection('users').doc(providerId);
    const providerSnap = await providerRef.get();
    if (!providerSnap.exists || providerSnap.data()?.isProvider !== true) {
      throw new HttpsError('not-found', 'Usta hesabı bulunamadı.');
    }

    const FieldValue = adminFieldValue();
    await providerRef.set(
      isMember
        ? {
            isCleanzaInternalTeam: true,
            internalTeamProvince: province,
            internalTeamAddedAt: FieldValue.serverTimestamp(),
            internalTeamAddedBy: ctx.uid,
          }
        : {
            isCleanzaInternalTeam: false,
            internalTeamRemovedAt: FieldValue.serverTimestamp(),
            internalTeamRemovedBy: ctx.uid,
          },
      { merge: true },
    );

    await writeStaffAudit({
      eventType: 'internal_team_membership_changed',
      actorUid: ctx.uid,
      providerId,
      isMember,
      province: province || null,
    });

    return { ok: true };
  },
);

export const dispatchJobToInternalTeam = onCall(
  { region: 'us-central1' },
  async (request) => {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'emergency.reassign');

    const jobId = String(request.data?.jobId ?? '').trim();
    const providerId = String(request.data?.providerId ?? '').trim();
    const manualPrice = Number(request.data?.manualPrice);

    if (!jobId) throw new HttpsError('invalid-argument', 'jobId gerekli.');
    if (!providerId) throw new HttpsError('invalid-argument', 'providerId gerekli.');
    if (!Number.isFinite(manualPrice) || manualPrice <= 0) {
      throw new HttpsError('invalid-argument', 'Geçerli bir fiyat girilmeli.');
    }

    const providerRef = db().collection('users').doc(providerId);
    const providerSnap = await providerRef.get();
    const providerData = providerSnap.data();
    if (!providerSnap.exists || !providerData || providerData.isCleanzaInternalTeam !== true) {
      throw new HttpsError('failed-precondition', 'Bu usta Cleanza Ekibi üyesi değil.');
    }
    if (providerData.providerStatus !== 'approved') {
      throw new HttpsError('failed-precondition', 'Usta hesabı onaylı değil.');
    }

    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
    const job = jobSnap.data() as Record<string, unknown>;

    const currentStatus = String(job.status ?? '').trim();
    if (!DISPATCHABLE_STATUSES.has(currentStatus)) {
      throw new HttpsError(
        'failed-precondition',
        `Bu iş artık yönlendirilemez (durum: ${currentStatus || 'bilinmiyor'}).`,
      );
    }

    const pricing = calculateCleanzaPricing(manualPrice);
    const publicFields = pricingFieldsForCustomer(pricing);
    const FieldValue = adminFieldValue();

    const offerRef = db().collection('offers').doc();
    const batch = db().batch();

    // Yönlendirmeden önce gönderilmiş rakip teklifler varsa (normal usta
    // teklif havuzu) hepsini elensin — bu iş artık Cleanza Ekibi'nde.
    const existingOffers = await db()
      .collection('offers')
      .where('jobId', '==', jobId)
      .get();
    for (const doc of existingOffers.docs) {
      batch.update(doc.ref, {
        status: 'not_selected',
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    batch.set(offerRef, {
      jobId,
      providerId,
      customerId: String(job.customerId ?? job.userId ?? ''),
      providerName: String(
        providerData.publicDisplayName ?? providerData.displayName ?? 'Cleanza Ekibi',
      ),
      providerEmail: String(providerData.email ?? ''),
      price: pricing.providerAmount,
      note: 'Cleanza Ekibi — personel tarafından manuel fiyatla yönlendirildi.',
      status: 'accepted',
      offerType: 'internal_team_dispatch',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      ...publicFields,
      ...(providerData.isTestAccount === true ? { isTestAccount: true } : {}),
    });

    batch.update(jobRef, {
      providerId,
      acceptedProviderId: providerId,
      acceptedOfferId: offerRef.id,
      selectedOfferId: offerRef.id,
      status: 'payment_pending',
      offerStatus: 'accepted',
      paymentStage: 'cleanzaEscrow',
      paymentStatus: 'pending',
      isMockPayment: false,
      agreedPrice: pricing.providerAmount,
      visibleToNormalProviders: false,
      dispatchedToInternalTeam: true,
      dispatchedByUid: ctx.uid,
      dispatchedAt: FieldValue.serverTimestamp(),
      addressLocked: true,
      fullAddressHidden: true,
      addressHiddenUntilPayment: true,
      lastStatusAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    const lockPayload = {
      activeJobId: jobId,
      isLockedByActiveJob: true,
      lockReason: 'offer_accepted_payment_pending',
      lockedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };
    batch.set(db().collection('users').doc(providerId), lockPayload, { merge: true });
    batch.set(db().collection('providers').doc(providerId), lockPayload, { merge: true });

    await batch.commit();

    await writeStaffAudit({
      eventType: 'job_dispatched_to_internal_team',
      actorUid: ctx.uid,
      jobId,
      providerId,
      manualPrice,
      isTestData: job.isTestData === true,
    });

    return {
      ok: true,
      jobId,
      offerId: offerRef.id,
      status: 'payment_pending',
    };
  },
);
