"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reassignInternalTeamJob = exports.dispatchJobToInternalTeam = exports.updateInternalTeamOfferPrice = exports.setInternalTeamMembership = void 0;
exports.isDispatchableJob = isDispatchableJob;
exports.evaluateInternalTeamReassign = evaluateInternalTeamReassign;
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
const https_1 = require("firebase-functions/v2/https");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const staff_permissions_1 = require("./staff_permissions");
const db = () => (0, admin_sdk_1.adminFirestore)();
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
// A "Cleanza Halletsin" job is quoted by staff, so it may be dispatched even
// while it still waits in the discovery queue (no operator can see it).
function isDispatchableJob(job) {
    const status = String(job.status ?? '').trim();
    if (DISPATCHABLE_STATUSES.has(status))
        return true;
    return job.cleanzaManaged === true && status === 'discovery_request_open';
}
/**
 * Bir onaylı usta hesabını Cleanza Ekibi üyesi olarak işaretler/kaldırır.
 * `users/{uid}.isCleanzaInternalTeam`/`internalTeamProvince` alanları
 * firestore.rules'taki isStaffReviewer() izinli-alan listesinde YOK — bu
 * bilinçli: PII olmayan ama iş akışını doğrudan etkileyen bu alanı
 * doğrudan client yazımına açmak yerine, denetim kaydı bırakan bu callable
 * üzerinden değiştirilir (aynı desen: setProviderAccountStatus).
 */
exports.setInternalTeamMembership = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'emergency.reassign');
    const providerId = String(request.data?.providerId ?? '').trim();
    const isMember = request.data?.isMember === true;
    const province = String(request.data?.province ?? '').trim();
    if (!providerId)
        throw new https_1.HttpsError('invalid-argument', 'providerId gerekli.');
    if (isMember && !province) {
        throw new https_1.HttpsError('invalid-argument', 'İl seçimi gerekli.');
    }
    const providerRef = db().collection('users').doc(providerId);
    const providerSnap = await providerRef.get();
    if (!providerSnap.exists || providerSnap.data()?.isProvider !== true) {
        throw new https_1.HttpsError('not-found', 'Usta hesabı bulunamadı.');
    }
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    await providerRef.set(isMember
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
        }, { merge: true });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'internal_team_membership_changed',
        actorUid: ctx.uid,
        providerId,
        isMember,
        province: province || null,
    });
    return { ok: true };
});
/**
 * Repricing for an already-dispatched Cleanza Ekibi job — e.g. the customer
 * negotiated after seeing the payment screen. Only valid while payment
 * hasn't actually started; mirrors updateProviderOffer.ts's guard for the
 * normal (competitive-bid) offer flow, adapted to the single accepted
 * internal_team_dispatch offer this flow creates instead of a pending one.
 */
exports.updateInternalTeamOfferPrice = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'emergency.reassign');
    const jobId = String(request.data?.jobId ?? '').trim();
    const manualPrice = Number(request.data?.manualPrice);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli.');
    if (!Number.isFinite(manualPrice) || manualPrice <= 0) {
        throw new https_1.HttpsError('invalid-argument', 'Geçerli bir fiyat girilmeli.');
    }
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    const jobRef = db().collection('jobs').doc(jobId);
    let offerId = '';
    let oldAmount = 0;
    let newAmount = 0;
    await db().runTransaction(async (tx) => {
        const jobSnap = await tx.get(jobRef);
        if (!jobSnap.exists)
            throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
        const job = jobSnap.data();
        if (job.dispatchedToInternalTeam !== true) {
            throw new https_1.HttpsError('failed-precondition', 'Bu iş Cleanza Ekibi\'ne yönlendirilmemiş.');
        }
        const paymentStatus = String(job.paymentStatus ?? '').trim();
        if (paymentStatus && paymentStatus !== 'pending') {
            throw new https_1.HttpsError('failed-precondition', 'Ödeme başladıktan sonra fiyat güncellenemez.');
        }
        offerId = String(job.acceptedOfferId ?? job.selectedOfferId ?? '');
        if (!offerId) {
            throw new https_1.HttpsError('failed-precondition', 'Bu işe bağlı teklif bulunamadı.');
        }
        const offerRef = db().collection('offers').doc(offerId);
        const offerSnap = await tx.get(offerRef);
        if (!offerSnap.exists)
            throw new https_1.HttpsError('not-found', 'Teklif bulunamadı.');
        const offer = offerSnap.data();
        if (offer.offerType !== 'internal_team_dispatch') {
            throw new https_1.HttpsError('failed-precondition', 'Bu teklif Cleanza Ekibi yönlendirmesi değil.');
        }
        oldAmount = Number(offer.price ?? 0);
        // Same urgent-job fee as the checkout, so the offer shows what is charged.
        const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(manualPrice, undefined, {
            isEmergency: job.isEmergency === true,
        });
        newAmount = pricing.providerAmount;
        const publicFields = (0, cleanza_pricing_1.pricingFieldsForCustomer)(pricing);
        tx.update(offerRef, {
            price: pricing.providerAmount,
            ...publicFields,
            updatedAt: FieldValue.serverTimestamp(),
            editHistory: FieldValue.arrayUnion([
                {
                    oldAmount,
                    newAmount,
                    changedAt: FieldValue.serverTimestamp(),
                    changedBy: ctx.uid,
                },
            ]),
        });
        tx.update(jobRef, {
            agreedPrice: pricing.providerAmount,
            updatedAt: FieldValue.serverTimestamp(),
        });
    });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'internal_team_offer_price_updated',
        actorUid: ctx.uid,
        jobId,
        offerId,
        oldAmount,
        newAmount,
    });
    return { ok: true, jobId, offerId };
});
exports.dispatchJobToInternalTeam = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'emergency.reassign');
    const jobId = String(request.data?.jobId ?? '').trim();
    const providerId = String(request.data?.providerId ?? '').trim();
    const manualPrice = Number(request.data?.manualPrice);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli.');
    if (!providerId)
        throw new https_1.HttpsError('invalid-argument', 'providerId gerekli.');
    if (!Number.isFinite(manualPrice) || manualPrice <= 0) {
        throw new https_1.HttpsError('invalid-argument', 'Geçerli bir fiyat girilmeli.');
    }
    const providerRef = db().collection('users').doc(providerId);
    const providerSnap = await providerRef.get();
    const providerData = providerSnap.data();
    if (!providerSnap.exists || !providerData || providerData.isCleanzaInternalTeam !== true) {
        throw new https_1.HttpsError('failed-precondition', 'Bu usta Cleanza Ekibi üyesi değil.');
    }
    if (providerData.providerStatus !== 'approved') {
        throw new https_1.HttpsError('failed-precondition', 'Usta hesabı onaylı değil.');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    const job = jobSnap.data();
    const currentStatus = String(job.status ?? '').trim();
    if (!isDispatchableJob(job)) {
        throw new https_1.HttpsError('failed-precondition', `Bu iş artık yönlendirilemez (durum: ${currentStatus || 'bilinmiyor'}).`);
    }
    const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(manualPrice, undefined, {
        isEmergency: job.isEmergency === true,
    });
    const publicFields = (0, cleanza_pricing_1.pricingFieldsForCustomer)(pricing);
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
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
        providerName: String(providerData.publicDisplayName ?? providerData.displayName ?? 'Cleanza Ekibi'),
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
    await (0, staff_permissions_1.writeStaffAudit)({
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
});
/**
 * Guard for moving an already-dispatched Cleanza Ekibi job to another team
 * account (2026-10-03: the first real job was dispatched to a sandbox seed
 * account with no iyzico sub-merchant, so the customer could not pay). Pure so
 * it can be tested without Firestore. It only allows a job that has NOT started
 * paying and only to an approved team account that can actually be paid (has an
 * iyzico sub-merchant key), so a reassignment can never create a second dead end.
 */
function evaluateInternalTeamReassign(input) {
    const fail = (message) => ({ ok: false, message });
    const { job, offer, newProviderId, newProvider, newFinance } = input;
    if (job.dispatchedToInternalTeam !== true)
        return fail("Bu iş Cleanza Ekibi'ne yönlendirilmemiş.");
    if (String(job.status ?? '').trim() !== 'payment_pending') {
        return fail('Yalnızca ödeme bekleyen işler yeniden atanabilir.');
    }
    const paymentStatus = String(job.paymentStatus ?? '').trim();
    if (paymentStatus && paymentStatus !== 'pending') {
        return fail('Ödeme başladıktan sonra usta değiştirilemez.');
    }
    if (!offer || offer.offerType !== 'internal_team_dispatch') {
        return fail('Bu iş için Cleanza Ekibi teklifi bulunamadı.');
    }
    if (String(job.providerId ?? '') === newProviderId)
        return fail('İş zaten bu hesapta.');
    if (!newProvider)
        return fail('Yeni usta hesabı bulunamadı.');
    if (newProvider.isCleanzaInternalTeam !== true)
        return fail('Yeni hesap Cleanza Ekibi üyesi değil.');
    if (newProvider.providerStatus !== 'approved')
        return fail('Yeni usta hesabı onaylı değil.');
    const subMerchantKey = String(newFinance?.subMerchantKey ?? '').trim();
    if (!subMerchantKey) {
        return fail('Yeni hesabın iyzico ödeme hesabı hazır değil. Önce IBAN/vergi profilini tamamlayıp onaylayın.');
    }
    const jobIsTest = job.isTestData === true;
    if (jobIsTest !== (newProvider.isTestAccount === true)) {
        return fail('Test ve gerçek hesap ayrımı uyuşmuyor.');
    }
    if (!jobIsTest && newFinance?.isTestData === true)
        return fail('Yeni hesabın ödeme profili test verisi.');
    return { ok: true };
}
/**
 * Moves a payment_pending Cleanza Ekibi job (and its internal_team_dispatch
 * offer) to another approved team account, keeping the price untouched, and
 * swaps the active-job lock. Staff only (emergency.reassign), audited.
 */
exports.reassignInternalTeamJob = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'emergency.reassign');
    const jobId = String(request.data?.jobId ?? '').trim();
    const newProviderId = String(request.data?.providerId ?? '').trim();
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli.');
    if (!newProviderId)
        throw new https_1.HttpsError('invalid-argument', 'providerId gerekli.');
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    const jobRef = db().collection('jobs').doc(jobId);
    let oldProviderId = '';
    let offerId = '';
    await db().runTransaction(async (tx) => {
        const jobSnap = await tx.get(jobRef);
        if (!jobSnap.exists)
            throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
        const job = jobSnap.data();
        oldProviderId = String(job.providerId ?? job.acceptedProviderId ?? '').trim();
        offerId = String(job.acceptedOfferId ?? job.selectedOfferId ?? '').trim();
        const offerRef = offerId ? db().collection('offers').doc(offerId) : null;
        const newUserRef = db().collection('users').doc(newProviderId);
        const newProviderDocRef = db().collection('providers').doc(newProviderId);
        const oldUserRef = oldProviderId ? db().collection('users').doc(oldProviderId) : null;
        const oldProviderDocRef = oldProviderId ? db().collection('providers').doc(oldProviderId) : null;
        const [offerSnap, newUserSnap, financeSnap, oldUserSnap, oldProviderDocSnap] = await Promise.all([
            offerRef ? tx.get(offerRef) : Promise.resolve(null),
            tx.get(newUserRef),
            tx.get(db().collection('providerFinancePrivate').doc(newProviderId)),
            oldUserRef ? tx.get(oldUserRef) : Promise.resolve(null),
            oldProviderDocRef ? tx.get(oldProviderDocRef) : Promise.resolve(null),
        ]);
        const newProvider = newUserSnap.exists ? newUserSnap.data() : undefined;
        const decision = evaluateInternalTeamReassign({
            job,
            offer: offerSnap?.exists ? offerSnap.data() : undefined,
            newProviderId,
            newProvider,
            newFinance: financeSnap.exists ? financeSnap.data() : undefined,
        });
        if (!decision.ok)
            throw new https_1.HttpsError('failed-precondition', decision.message);
        tx.update(jobRef, {
            providerId: newProviderId,
            acceptedProviderId: newProviderId,
            reassignedFromProviderId: oldProviderId || null,
            reassignedAt: FieldValue.serverTimestamp(),
            reassignedByUid: ctx.uid,
            updatedAt: FieldValue.serverTimestamp(),
        });
        tx.update(offerRef, {
            providerId: newProviderId,
            providerName: String(newProvider?.publicDisplayName ?? newProvider?.displayName ?? 'Cleanza Ekibi'),
            providerEmail: String(newProvider?.email ?? ''),
            reassignedFromProviderId: oldProviderId || null,
            updatedAt: FieldValue.serverTimestamp(),
        });
        // Release the old account's lock only when it is still locked by THIS job.
        const releasePayload = {
            activeJobId: FieldValue.delete(),
            isLockedByActiveJob: false,
            lockReason: FieldValue.delete(),
            updatedAt: FieldValue.serverTimestamp(),
        };
        if (oldUserRef && oldUserSnap?.exists && oldUserSnap.data()?.activeJobId === jobId) {
            tx.set(oldUserRef, releasePayload, { merge: true });
        }
        if (oldProviderDocRef && oldProviderDocSnap?.exists && oldProviderDocSnap.data()?.activeJobId === jobId) {
            tx.set(oldProviderDocRef, releasePayload, { merge: true });
        }
        const lockPayload = {
            activeJobId: jobId,
            isLockedByActiveJob: true,
            lockReason: 'offer_accepted_payment_pending',
            lockedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
        };
        tx.set(newUserRef, lockPayload, { merge: true });
        tx.set(newProviderDocRef, lockPayload, { merge: true });
    });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'internal_team_job_reassigned',
        actorUid: ctx.uid,
        jobId,
        offerId,
        fromProviderId: oldProviderId,
        providerId: newProviderId,
    });
    return { ok: true, jobId, offerId, providerId: newProviderId };
});
