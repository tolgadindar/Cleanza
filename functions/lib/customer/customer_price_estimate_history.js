"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCustomerPriceEstimateRecord = exports.listCustomerPriceEstimates = exports.saveCustomerPriceEstimate = void 0;
exports.saveCustomerPriceEstimateHandler = saveCustomerPriceEstimateHandler;
exports.listCustomerPriceEstimatesHandler = listCustomerPriceEstimatesHandler;
exports.getCustomerPriceEstimateRecordHandler = getCustomerPriceEstimateRecordHandler;
/**
 * Phase 20 P1 — Customer price estimate history (no automatic job creation).
 */
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const app_check_policy_1 = require("../security/app_check_policy");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const db = () => (0, admin_sdk_1.adminFirestore)();
function correlationId() {
    return `est_${(0, crypto_1.randomUUID)().replace(/-/g, '').slice(0, 16)}`;
}
function estimatesCol(uid) {
    return db().collection('customer_price_estimates').doc(uid).collection('estimates');
}
async function saveCustomerPriceEstimateHandler(request) {
    (0, app_check_policy_1.observeAppCheckToken)(request, 'saveCustomerPriceEstimate');
    const uid = (0, phone_verification_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    await (0, abuse_rate_limit_1.assertUserRateLimit)({
        subjectId: uid,
        action: 'saveCustomerPriceEstimate',
        ...abuse_rate_limit_1.RATE_LIMITS.saveCustomerPriceEstimate,
    });
    const estimate = request.data?.estimate;
    if (!estimate || typeof estimate !== 'object') {
        throw new https_1.HttpsError('invalid-argument', 'Tahmin verisi gerekli.');
    }
    const input = request.data?.input;
    const estimateId = (0, phone_verification_core_1.text)(request.data?.estimateId) || estimatesCol(uid).doc().id;
    const ref = estimatesCol(uid).doc(estimateId);
    const est = estimate;
    await ref.set({
        estimateId,
        customerId: uid,
        categoryId: (0, phone_verification_core_1.text)(input?.categoryId ?? est.categoryId),
        categoryName: (0, phone_verification_core_1.text)(input?.categoryName ?? est.categoryName),
        city: (0, phone_verification_core_1.text)(input?.city ?? est.city),
        district: (0, phone_verification_core_1.text)(input?.district ?? est.district),
        scopeLabel: (0, phone_verification_core_1.text)(input?.scopeLabel ?? est.scopeLabel),
        urgency: (0, phone_verification_core_1.text)(input?.urgency ?? est.urgency) || null,
        minTry: Number(est.minTry ?? est.min ?? 0),
        maxTry: Number(est.maxTry ?? est.max ?? 0),
        confidence: (0, phone_verification_core_1.text)(est.confidence) || 'medium',
        factors: Array.isArray(est.factors) ? est.factors : [],
        nonBindingWarning: (0, phone_verification_core_1.text)(est.nonBindingWarning) ||
            'Bu tahmin bağlayıcı değildir; nihai fiyat iş kapsamına göre değişebilir.',
        validUntil: est.validUntil ?? null,
        environment: (0, phone_verification_core_1.text)(request.data?.environment) || 'sandbox',
        isTestData: Boolean(request.data?.testRunId),
        testRunId: (0, phone_verification_core_1.text)(request.data?.testRunId) || null,
        savedAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        correlationId: correlationId(),
    }, { merge: true });
    return { ok: true, estimateId };
}
async function listCustomerPriceEstimatesHandler(request) {
    const uid = (0, phone_verification_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const limit = Math.min(Math.max(Number(request.data?.limit ?? 20), 1), 50);
    const snap = await estimatesCol(uid).orderBy('savedAt', 'desc').limit(limit).get();
    const estimates = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return { ok: true, estimates };
}
async function getCustomerPriceEstimateRecordHandler(request) {
    const uid = (0, phone_verification_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const estimateId = (0, phone_verification_core_1.text)(request.data?.estimateId);
    if (!estimateId)
        throw new https_1.HttpsError('invalid-argument', 'Tahmin kimliği gerekli.');
    const snap = await estimatesCol(uid).doc(estimateId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Kayıtlı tahmin bulunamadı.');
    return { ok: true, estimate: { id: snap.id, ...snap.data() } };
}
exports.saveCustomerPriceEstimate = (0, https_1.onCall)({ region: 'us-central1' }, saveCustomerPriceEstimateHandler);
exports.listCustomerPriceEstimates = (0, https_1.onCall)({ region: 'us-central1' }, listCustomerPriceEstimatesHandler);
exports.getCustomerPriceEstimateRecord = (0, https_1.onCall)({ region: 'us-central1' }, getCustomerPriceEstimateRecordHandler);
