"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.submitProviderOffer = void 0;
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
const phone_verification_core_1 = require("../identity/phone_verification_core");
const project_desk_core_1 = require("./project_desk_core");
const db = () => (0, admin_sdk_1.adminFirestore)();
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
    const status = (0, phone_verification_core_1.text)(job.status);
    const offerStatus = (0, phone_verification_core_1.text)(job.offerStatus);
    const openStatuses = new Set(['open', 'waiting_offers', 'offer_received', 'discovery_request_open']);
    if (!openStatuses.has(status) && offerStatus !== 'waiting_offers' && offerStatus !== 'locked_until_discovery') {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş artık teklif kabul etmiyor.');
    }
    const existing = await db().collection('offers')
        .where('jobId', '==', jobId)
        .where('providerId', '==', providerId)
        .where('status', '==', 'pending')
        .limit(1)
        .get();
    if (!existing.empty) {
        throw new https_1.HttpsError('already-exists', 'Bu iş için zaten bekleyen bir teklifiniz var.');
    }
    const providerSnap = await db().collection('users').doc(providerId).get();
    const provider = providerSnap.data() ?? {};
    const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(price);
    const customerId = (0, phone_verification_core_1.text)(job.customerId ?? job.userId);
    if (!customerId)
        throw new https_1.HttpsError('failed-precondition', 'İş müşteri bilgisi eksik.');
    const offerRef = db().collection('offers').doc();
    const publicFields = (0, cleanza_pricing_1.pricingFieldsForFirestore)(pricing);
    await offerRef.set({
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
        ...(provider.isTestAccount === true ? { isTestAccount: true } : {}),
    });
    const nextOfferCount = Number(job.offerCount ?? 0) + 1;
    const jobUpdate = {
        offerCount: nextOfferCount,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    };
    if (openStatuses.has(status)) {
        jobUpdate.status = 'offer_received';
        jobUpdate.offerStatus = 'offers_received';
    }
    else if (offerStatus === 'waiting_offers') {
        jobUpdate.offerStatus = 'offers_received';
    }
    await db().collection('jobs').doc(jobId).update(jobUpdate);
    return { ok: true, offerId: offerRef.id };
}
exports.submitProviderOffer = (0, https_1.onCall)({ region: 'us-central1' }, submitProviderOfferHandler);
