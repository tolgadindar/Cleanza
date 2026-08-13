"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assertProviderCanSubmitOffer = assertProviderCanSubmitOffer;
/**
 * Server-authoritative gate for "can this provider submit a normal offer on
 * this job" — category, service area, badge/trust, and regulated-credential
 * checks. Mirrors the client-side decision engine in
 * lib/core/marketplace/job_visibility_service.dart /
 * lib/core/authorization/provider_authorization_service.dart, which until
 * now had no server-side equivalent: submitProviderOfferHandler and the
 * Firestore `isValidProviderOfferCreate()` rule only checked approval
 * status, legal/phone gates, and job-open/duplicate-offer — not category,
 * region, or badge eligibility. Composes existing canonical helpers rather
 * than re-deriving the rules (see DO_NOT_DUPLICATE.md).
 */
const https_1 = require("firebase-functions/v2/https");
const provider_match_helpers_1 = require("./provider_match_helpers");
const provider_eligibility_1 = require("./provider_eligibility");
const regulated_credentials_1 = require("./regulated_credentials");
const regulated_work_gate_1 = require("./regulated_work_gate");
function text(value) {
    return String(value ?? '').trim();
}
/**
 * Throws HttpsError('failed-precondition', ..., { code }) on any denial.
 * `code` values: provider-not-approved | category-not-authorized |
 * outside-service-area | badge-required | license-required |
 * discovery-only-job.
 */
async function assertProviderCanSubmitOffer(input) {
    const { providerId, job } = input;
    const provider = input.provider;
    if (job.visibleToNormalProviders === false) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş yalnızca keşif operatörü sürecine açık; normal teklif verilemez.', { code: 'discovery-only-job' });
    }
    if (!(0, provider_match_helpers_1.isEligibleNormalProvider)({ ...provider, uid: providerId })) {
        throw new https_1.HttpsError('failed-precondition', 'Usta hesabı bu işlem için onaylı/aktif değil.', { code: 'provider-not-approved' });
    }
    if (!(0, provider_match_helpers_1.providerServesCategory)(provider, job)) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş, kayıtlı hizmet kategorilerinizin dışında.', { code: 'category-not-authorized' });
    }
    if (!(0, provider_match_helpers_1.providerCoversLocation)(provider, {
        city: text(job.city),
        district: text(job.district),
        neighborhood: text(job.neighborhood),
    })) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş, hizmet bölgenizin dışında.', { code: 'outside-service-area' });
    }
    const environment = job.isTestData === true ? 'sandbox' : 'live';
    const trustResult = await (0, provider_eligibility_1.validateProviderOperationalEligibility)(provider, {
        providerId,
        category: text(job.category ?? job.categoryName ?? job.categoryId),
        environment,
        testRunId: text(job.testRunId) || undefined,
        isEmergency: job.isEmergency === true,
        isHighValue: Number(job.totalPrice ?? job.price ?? 0) >= 5000,
        jobId: text(job.id ?? job.jobId),
    });
    if (!trustResult.ok) {
        throw new https_1.HttpsError('failed-precondition', trustResult.reason, {
            code: 'badge-required',
            reasonCode: trustResult.code,
        });
    }
    // No-ops (ok: true) when the job isn't pest/periodic-regulated.
    await (0, regulated_credentials_1.assertPestProviderEligible)({ providerId, job });
    await (0, regulated_credentials_1.assertPeriodicSpecialistEligible)({ providerId, job });
    // Generalized, catalog-driven check for every other regulated category
    // (usta belge sistemi, operatör onayı 2026-08-03) — no-op when the
    // resolved category has no requiredProviderDocuments, or when the job's
    // free text doesn't match a conditional regulatedWorkIndicator.
    await (0, regulated_work_gate_1.assertRegulatedWorkEligible)({ providerId, job });
}
