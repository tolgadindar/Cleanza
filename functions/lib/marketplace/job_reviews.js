"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.submitJobReview = exports.__jobReviewsTestHelpers = void 0;
/**
 * Server-authoritative customer review submission (usta profili genişletmesi,
 * operatör talebi 2026-08-03). The client previously wrote directly to the
 * `reviews` collection with no validation at all — no check that the caller
 * was actually the job's customer, that the job was completed, or that a
 * job wasn't reviewed twice. firestore.rules now denies all direct client
 * writes to `reviews`; this callable is the only way a review gets created.
 */
const https_1 = require("firebase-functions/v2/https");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const app_check_policy_1 = require("../security/app_check_policy");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const usta_tier_1 = require("./usta_tier");
const db = () => (0, admin_sdk_1.adminFirestore)();
/** Job statuses that represent genuinely finished work — cancelled/rejected
 * jobs are not reviewable. Mirrors the 'completed' family used elsewhere
 * (see customer_open_jobs_policy.ts's CUSTOMER_JOB_TERMINAL_STATUSES, which
 * is broader and includes cancellation states this deliberately excludes). */
const REVIEWABLE_STATUSES = new Set(['completed', 'project_completed']);
function isValidRating(rating) {
    const n = Number(rating);
    return Number.isInteger(n) && n >= 1 && n <= 5;
}
const REVIEW_DIMENSIONS = ['quality', 'punctuality', 'communication', 'tidiness'];
/** Parses the optional per-dimension ratings (İş Kalitesi/Zamanlama/İletişim/
 * Temizlik). Returns null if the field is entirely absent, so older cached
 * clients that only send an overall `rating` keep working unchanged. Throws
 * if the field is present but any dimension is missing/out of range — a
 * partial submission is rejected rather than silently averaged over fewer
 * stars than the customer actually saw on screen. */
function parseDimensionRatings(raw) {
    if (raw === undefined || raw === null)
        return null;
    if (typeof raw !== 'object') {
        throw new https_1.HttpsError('invalid-argument', 'dimensionRatings geçersiz.');
    }
    const source = raw;
    const parsed = {};
    for (const dim of REVIEW_DIMENSIONS) {
        if (!isValidRating(source[dim])) {
            throw new https_1.HttpsError('invalid-argument', `${dim} puanı 1 ile 5 arasında olmalı.`);
        }
        parsed[dim] = Number(source[dim]);
    }
    return parsed;
}
function resolveReviewedProviderId(job) {
    return String(job.acceptedProviderId ?? job.assignedProviderId ?? job.providerId ?? '').trim();
}
exports.__jobReviewsTestHelpers = {
    REVIEWABLE_STATUSES,
    isValidRating,
    resolveReviewedProviderId,
};
exports.submitJobReview = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    (0, app_check_policy_1.observeAppCheckToken)(request, 'submitJobReview');
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    await (0, abuse_rate_limit_1.assertUserRateLimit)({
        subjectId: uid,
        action: 'submitJobReview',
        ...abuse_rate_limit_1.RATE_LIMITS.submitJobReview,
    });
    const jobId = String(request.data?.jobId ?? '').trim();
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli.');
    const dimensionRatings = parseDimensionRatings(request.data?.dimensionRatings);
    let rating;
    if (dimensionRatings) {
        // Server computes the overall from the dimensions — never trusts a
        // client-sent overall alongside dimensions, so the two can't drift.
        const sum = REVIEW_DIMENSIONS.reduce((acc, dim) => acc + dimensionRatings[dim], 0);
        rating = Math.round(sum / REVIEW_DIMENSIONS.length);
    }
    else {
        if (!isValidRating(request.data?.rating)) {
            throw new https_1.HttpsError('invalid-argument', 'Puan 1 ile 5 arasında tam sayı olmalı.');
        }
        rating = Number(request.data?.rating);
    }
    const comment = String(request.data?.comment ?? '').trim();
    if (comment.length > 1000) {
        throw new https_1.HttpsError('invalid-argument', 'Yorum en fazla 1000 karakter olabilir.');
    }
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    const job = jobSnap.data();
    if (String(job.customerId ?? '') !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu işi yalnızca müşterisi değerlendirebilir.');
    }
    const status = String(job.status ?? '').trim().toLowerCase();
    if (!REVIEWABLE_STATUSES.has(status)) {
        throw new https_1.HttpsError('failed-precondition', 'Yalnızca tamamlanmış işler değerlendirilebilir.');
    }
    const providerId = resolveReviewedProviderId(job);
    if (!providerId) {
        throw new https_1.HttpsError('failed-precondition', 'Bu işe atanmış bir usta bulunamadı.');
    }
    // Deterministic doc id (== jobId) enforces one review per job at the
    // write layer, not just an application-level check.
    const reviewRef = db().collection('reviews').doc(jobId);
    const existing = await reviewRef.get();
    if (existing.exists) {
        throw new https_1.HttpsError('already-exists', 'Bu iş için zaten bir değerlendirme gönderilmiş.');
    }
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    const isTestData = job.isTestData === true;
    const batch = db().batch();
    batch.set(reviewRef, {
        jobId,
        providerId,
        customerId: uid,
        // Snapshot of the job's own customer-facing name at review time — the
        // provider screen prefers this over a live account lookup so a review
        // stays attributed to whoever the job was actually for, unaffected by
        // any later change to the submitting account's own profile name.
        customerName: String(job.customerName ?? job.customerPublicName ?? '').trim() || null,
        rating,
        dimensionRatings: dimensionRatings ?? null,
        comment,
        createdAt: FieldValue.serverTimestamp(),
        isTestData,
        testRunId: isTestData ? (job.testRunId ?? null) : null,
    });
    // Denormalized counter for customer-facing "N değerlendirme" displays —
    // see lib/core/marketplace/provider_rating_resolver.dart, which
    // previously (incorrectly) showed completed-job count instead.
    batch.set(db().collection('users').doc(providerId), { reviewCount: FieldValue.increment(1) }, { merge: true });
    // Ürün + montaj siparişi: puan sipariş kalemlerindeki ürünlere de işlenir
    // (yorum yalnız tamamlanmış siparişin müşterisinden — yukarıdaki kontroller).
    if (String(job.jobKind ?? '') === 'product_install' && Array.isArray(job.productItems)) {
        const listingIds = new Set(job.productItems
            .map((item) => String(item.listingId ?? '').trim())
            .filter(Boolean));
        for (const listingId of listingIds) {
            batch.set(db().collection('productListings').doc(listingId), { ratingSum: FieldValue.increment(rating), ratingCount: FieldValue.increment(1) }, { merge: true });
        }
    }
    await batch.commit();
    await (0, usta_tier_1.refreshUstaTierQuietly)(providerId);
    return { ok: true };
});
