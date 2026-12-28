"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.submitProviderOffer = void 0;
exports.resolveOfferEquipmentMatch = resolveOfferEquipmentMatch;
exports.submitProviderOfferHandler = submitProviderOfferHandler;
/**
 * Phase 20 P1 — Server-authoritative provider offer submit with phone gate.
 */
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const legal_acceptance_assert_1 = require("../legal/legal_acceptance_assert");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const app_check_policy_1 = require("../security/app_check_policy");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const phone_identity_registry_1 = require("../identity/phone_identity_registry");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const service_catalog_1 = require("../services/service_catalog");
const project_desk_core_1 = require("./project_desk_core");
const provider_offer_eligibility_1 = require("./provider_offer_eligibility");
const db = () => (0, admin_sdk_1.adminFirestore)();
/**
 * Yumuşak ekipman eşleştirme sinyali (katı filtre değil — ekipmansız usta
 * da teklif verebilir). Kategorinin requiredEquipment listesi boşsa her
 * zaman true. Teklif oluşturulduğu anda denormalize edilir (offer.providerEquipped)
 * — müşteri tarafında sıralama artışı + "Ekipmanlı" rozeti için kullanılır.
 */
function resolveOfferEquipmentMatch(providerEquipment, job) {
    const required = (0, service_catalog_1.resolveServiceConfigOrFallback)({
        categoryId: job.category,
        categoryName: job.category,
    }).requiredEquipment ?? [];
    if (required.length === 0)
        return true;
    const owned = Array.isArray(providerEquipment)
        ? providerEquipment.map((v) => String(v))
        : [];
    return required.every((item) => owned.includes(item));
}
async function submitProviderOfferHandler(request) {
    (0, app_check_policy_1.observeAppCheckToken)(request, 'submitProviderOffer');
    const providerId = (0, phone_verification_core_1.text)(request.auth?.uid);
    if (!providerId)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    await (0, abuse_rate_limit_1.assertUserRateLimit)({
        subjectId: providerId,
        action: 'submitProviderOffer',
        ...abuse_rate_limit_1.RATE_LIMITS.submitProviderOffer,
    });
    await (0, phone_verification_core_1.assertProviderCanSubmitOffer)(providerId, request.auth?.token?.phone_number);
    const jobId = (0, phone_verification_core_1.text)(request.data?.jobId);
    const price = Number(request.data?.price);
    const note = (0, phone_verification_core_1.text)(request.data?.note) || null;
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'İş kimliği gerekli.');
    if (!Number.isFinite(price) || price <= 0) {
        throw new https_1.HttpsError('invalid-argument', 'Geçerli bir teklif tutarı girin.');
    }
    await (0, legal_acceptance_assert_1.assertLegalRequirements)({
        uid: providerId,
        actionKey: legal_acceptance_assert_1.LegalProtectedAction.providerOfferSubmit,
        isTestData: Boolean(request.data?.testRunId),
    });
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    const job = jobSnap.data();
    if ((0, project_desk_core_1.isProjectDeskMarketplaceBlocked)(job) || (0, phone_verification_core_1.text)(job.status) === 'project_review_required') {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş Cleanza Proje Masası incelemesindedir; teklif verilemez.');
    }
    const assignedProvider = (0, phone_verification_core_1.text)(job.providerId);
    if (assignedProvider && assignedProvider !== providerId) {
        throw new https_1.HttpsError('failed-precondition', 'Bu işe zaten bir usta atanmış.');
    }
    const openStatuses = new Set(['open', 'waiting_offers', 'offer_received', 'discovery_request_open']);
    const providerSnap = await db().collection('users').doc(providerId).get();
    const provider = providerSnap.data() ?? {};
    const customerId = (0, phone_verification_core_1.text)(job.customerId ?? job.userId);
    if (!customerId)
        throw new https_1.HttpsError('failed-precondition', 'İş müşteri bilgisi eksik.');
    if ((await (0, phone_identity_registry_1.separateBuyerOwnerUid)(customerId)) === providerId) {
        throw new https_1.HttpsError('failed-precondition', 'Kendi işinize teklif veremezsiniz.');
    }
    // Category / service-area / badge-trust / regulated-credential gate —
    // see provider_offer_eligibility.ts for what this covers and why it
    // exists (previously enforced only client-side).
    await (0, provider_offer_eligibility_1.assertProviderCanSubmitOffer)({ providerId, provider, job });
    const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(price, undefined, {
        isEmergency: job.isEmergency === true,
    });
    const offerRef = db().collection('offers').doc();
    // Public offer doc is readable by any signed-in user (firestore.rules
    // `offers/{offerId}: allow read: if isSignedIn()`) — internal revenue
    // fields (cleanzaGrossRevenue, cleanzaNetAfterIyzico) must never land here;
    // onOfferCreated already mirrors the full breakdown into the staff-only
    // admin_financials/current subcollection via createOfferAdminFinancials.
    const publicFields = (0, cleanza_pricing_1.pricingFieldsForCustomer)(pricing);
    const jobRef = db().collection('jobs').doc(jobId);
    // Duplicate-pending-offer check + offer create + job counters are done
    // inside one transaction so two concurrent submits from the same
    // provider/job can't both pass the "no pending offer yet" read before
    // either write lands (Firestore transactions retry on conflicting reads,
    // so only one of the concurrent calls can win).
    await db().runTransaction(async (tx) => {
        const jobSnapTx = await tx.get(jobRef);
        if (!jobSnapTx.exists)
            throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
        const jobTx = jobSnapTx.data();
        // Staff may have invited a different usta since the read above.
        (0, provider_offer_eligibility_1.assertCleanzaManagedAccess)(providerId, jobTx);
        const assignedProviderTx = (0, phone_verification_core_1.text)(jobTx.providerId);
        if (assignedProviderTx && assignedProviderTx !== providerId) {
            throw new https_1.HttpsError('failed-precondition', 'Bu işe zaten bir usta atanmış.');
        }
        const statusTx = (0, phone_verification_core_1.text)(jobTx.status);
        const offerStatusTx = (0, phone_verification_core_1.text)(jobTx.offerStatus);
        if (!openStatuses.has(statusTx) &&
            offerStatusTx !== 'waiting_offers' &&
            offerStatusTx !== 'locked_until_discovery') {
            throw new https_1.HttpsError('failed-precondition', 'Bu iş artık teklif kabul etmiyor.');
        }
        const existingTx = await tx.get(db().collection('offers')
            .where('jobId', '==', jobId)
            .where('providerId', '==', providerId)
            .where('status', '==', 'pending')
            .limit(1));
        if (!existingTx.empty) {
            throw new https_1.HttpsError('already-exists', 'Bu iş için zaten bekleyen bir teklifiniz var.');
        }
        tx.set(offerRef, {
            jobId,
            providerId,
            customerId,
            providerName: (0, phone_verification_core_1.text)(provider.publicDisplayName ?? provider.displayName) || 'Usta',
            providerEmail: (0, phone_verification_core_1.text)(provider.email),
            price: pricing.providerAmount,
            note,
            status: 'pending',
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
            ...publicFields,
            providerEquipped: resolveOfferEquipmentMatch(provider.equipmentCapabilities, jobTx),
            ...(provider.isTestAccount === true ? { isTestAccount: true } : {}),
        });
        const jobUpdate = {
            offerCount: Number(jobTx.offerCount ?? 0) + 1,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        };
        if (openStatuses.has(statusTx)) {
            jobUpdate.status = 'offer_received';
            jobUpdate.offerStatus = 'offers_received';
        }
        else if (offerStatusTx === 'waiting_offers') {
            jobUpdate.offerStatus = 'offers_received';
        }
        tx.update(jobRef, jobUpdate);
    });
    return { ok: true, offerId: offerRef.id };
}
exports.submitProviderOffer = (0, https_1.onCall)({ region: 'us-central1' }, submitProviderOfferHandler);
