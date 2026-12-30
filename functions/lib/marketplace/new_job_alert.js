"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.announcesToProviders = announcesToProviders;
exports.providersToAlert = providersToAlert;
/**
 * Who hears about a newly opened job (onJobCreated in index.ts). Same rules as
 * bidding (provider_match_helpers.ts), so an usta is told about exactly the
 * jobs they may bid on. The old query asked for `categories` and
 * `status: 'active'`, which no account writes, so it matched nobody.
 */
const provider_match_helpers_1 = require("./provider_match_helpers");
/** Statuses a job can be created in while nobody may bid on it yet. */
const NOT_OPEN_YET = new Set(['pending_phone_verification', 'project_review_required']);
/** false for test data, and for jobs no usta may see yet. */
function announcesToProviders(job) {
    if (job.isTestData === true || job.jobKind === 'product_install' || job.cleanzaManaged === true)
        return false;
    // The chosen usta alone is asked (fixed_price_orders.ts).
    if (job.organizationId || job.fixedPriceOrder)
        return false;
    return !NOT_OPEN_YET.has(String(job.status ?? ''));
}
/** Ustas (discovery operators for a job that needs a site visit first) to tell about this job. */
function providersToAlert(job, providers, 
/** The usta behind the customer's separate account: not told about their own job. */
customerOwnerUid = '') {
    if (!announcesToProviders(job))
        return [];
    const discovery = job.requiresDiscovery === true;
    const location = {
        city: String(job.city ?? ''),
        district: String(job.district ?? ''),
        neighborhood: String(job.neighborhood ?? ''),
    };
    return providers.filter((provider) => provider.isTestAccount !== true &&
        provider.uid !== job.customerId &&
        provider.uid !== customerOwnerUid &&
        (discovery ? (0, provider_match_helpers_1.isEligibleDiscoveryProvider)(provider) : (0, provider_match_helpers_1.isEligibleNormalProvider)(provider)) &&
        (discovery || (0, provider_match_helpers_1.providerServesCategory)(provider, job)) &&
        (0, provider_match_helpers_1.providerHasServiceAreaConfigured)(provider) &&
        (discovery ? (0, provider_match_helpers_1.providerCoversLocation)(provider, location) : (0, provider_match_helpers_1.providerMayWorkAt)(provider, location)));
}
