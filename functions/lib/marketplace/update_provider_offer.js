"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateProviderOffer = void 0;
exports.updateProviderOfferHandler = updateProviderOfferHandler;
/**
 * Server-authoritative provider offer price update.
 *
 * Mirrors submit_provider_offer.ts: the client must never compute or write
 * commission/VAT/customerTotal fields directly (see cleanza_pricing.ts —
 * "Client tarafından gönderilen finansal toplamlar güvenilir kabul edilmez").
 * Previously this recompute happened client-side and was written straight to
 * Firestore (see firestore.rules isValidProviderOfferPriceUpdate, now
 * removed); this callable replaces that path.
 */
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const ai_core_1 = require("../ai/ai_core");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const app_check_policy_1 = require("../security/app_check_policy");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const fixed_price_order_core_1 = require("./fixed_price_order_core");
const db = () => (0, admin_sdk_1.adminFirestore)();
const OPEN_JOB_PAYMENT_STATUSES = new Set(['not_paid', 'odeme_alinmadi', 'pending']);
async function updateProviderOfferHandler(request) {
    (0, app_check_policy_1.observeAppCheckToken)(request, 'updateProviderOffer');
    const providerId = (0, phone_verification_core_1.text)(request.auth?.uid);
    if (!providerId)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    await (0, abuse_rate_limit_1.assertUserRateLimit)({
        subjectId: providerId,
        action: 'updateProviderOffer',
        ...abuse_rate_limit_1.RATE_LIMITS.updateProviderOffer,
    });
    const offerId = (0, phone_verification_core_1.text)(request.data?.offerId);
    const newPrice = Number(request.data?.price ?? request.data?.newPrice);
    // The customer reads the note: no phone, e-mail or IBAN in it.
    const note = (0, ai_core_1.redactSensitiveFragments)((0, phone_verification_core_1.text)(request.data?.note)).text || null;
    if (!offerId)
        throw new https_1.HttpsError('invalid-argument', 'Teklif kimliği gerekli.');
    if (!Number.isFinite(newPrice) || newPrice <= 0) {
        throw new https_1.HttpsError('invalid-argument', 'Geçerli bir teklif tutarı girin.');
    }
    const offerRef = db().collection('offers').doc(offerId);
    await db().runTransaction(async (tx) => {
        const offerSnap = await tx.get(offerRef);
        if (!offerSnap.exists)
            throw new https_1.HttpsError('not-found', 'Teklif bulunamadı.');
        const offer = offerSnap.data();
        if ((0, phone_verification_core_1.text)(offer.providerId) !== providerId) {
            throw new https_1.HttpsError('permission-denied', 'Bu teklifi güncelleme yetkiniz yok.');
        }
        if ((0, phone_verification_core_1.text)(offer.status) !== 'pending') {
            throw new https_1.HttpsError('failed-precondition', 'Yalnızca bekleyen teklifler güncellenebilir.');
        }
        if (offer.offerType === fixed_price_order_core_1.FIXED_PRICE_OFFER) {
            throw new https_1.HttpsError('failed-precondition', 'Hazır fiyattan gelen siparişin tutarı değişmez. Ek iş çıkarsa ek iş kaydı açın.');
        }
        const jobId = (0, phone_verification_core_1.text)(offer.jobId);
        if (!jobId)
            throw new https_1.HttpsError('failed-precondition', 'Teklif iş bilgisi eksik.');
        const jobRef = db().collection('jobs').doc(jobId);
        const jobSnap = await tx.get(jobRef);
        if (!jobSnap.exists)
            throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
        const job = jobSnap.data();
        const assignedProvider = (0, phone_verification_core_1.text)(job.providerId);
        if (assignedProvider) {
            throw new https_1.HttpsError('failed-precondition', 'Bu işe zaten bir usta atanmış.');
        }
        const paymentStatus = 'paymentStatus' in job ? (0, phone_verification_core_1.text)(job.paymentStatus) : null;
        if (paymentStatus !== null && !OPEN_JOB_PAYMENT_STATUSES.has(paymentStatus)) {
            throw new https_1.HttpsError('failed-precondition', 'Ödeme başladıktan sonra teklif güncellenemez.');
        }
        const oldAmount = Number(offer.price ?? 0);
        const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(newPrice, undefined, {
            isEmergency: job.isEmergency === true,
        });
        // Public offer doc is readable by any signed-in user (firestore.rules
        // `offers/{offerId}: allow read: if isSignedIn()`) — only customer-safe
        // fields belong here. Internal revenue fields (cleanzaGrossRevenue,
        // cleanzaNetAfterIyzico) live exclusively in the staff-only
        // admin_financials/current subcollection below.
        const publicFields = (0, cleanza_pricing_1.pricingFieldsForCustomer)(pricing);
        const adminFields = (0, cleanza_pricing_1.pricingFieldsForFirestore)(pricing);
        const historyEntry = {
            oldAmount,
            newAmount: pricing.providerAmount,
            changedAt: firestore_1.FieldValue.serverTimestamp(),
            changedBy: providerId,
        };
        tx.update(offerRef, {
            price: pricing.providerAmount,
            ...publicFields,
            ...(note != null ? { note } : {}),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
            editHistory: firestore_1.FieldValue.arrayUnion([historyEntry]),
        });
        tx.set(offerRef.collection('admin_financials').doc('current'), {
            ...adminFields,
            source: 'updateProviderOffer',
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true });
    });
    return { ok: true, offerId };
}
exports.updateProviderOffer = (0, https_1.onCall)({ region: 'us-central1' }, updateProviderOfferHandler);
