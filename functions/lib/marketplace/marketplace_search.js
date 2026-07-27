"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchMarketplaceProviders = void 0;
exports.searchMarketplaceProvidersHandler = searchMarketplaceProvidersHandler;
/**
 * Phase 20 P1 — Customer marketplace provider search (privacy-safe, filtered).
 */
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const app_check_policy_1 = require("../security/app_check_policy");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const db = () => (0, admin_sdk_1.adminFirestore)();
const PAGE_SIZE = 20;
const CATEGORY_ALIASES = {
    pest_control: ['ilaçlama', 'ilaclama', 'pest', 'haşere', 'hasere'],
    periodic_maintenance: ['periyodik bakım', 'periyodik bakim', 'bakım', 'maintenance'],
};
function normalizeQuery(q) {
    return q.toLowerCase().replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c').trim();
}
function matchesCategory(provider, query) {
    const categories = [
        ...(Array.isArray(provider.categories) ? provider.categories : []),
        ...(Array.isArray(provider.serviceCategories) ? provider.serviceCategories : []),
        (0, phone_verification_core_1.text)(provider.primaryCategory),
        (0, phone_verification_core_1.text)(provider.profession),
    ].map((c) => normalizeQuery(String(c)));
    if (!query)
        return true;
    const nq = normalizeQuery(query);
    if (categories.some((c) => c.includes(nq) || nq.includes(c)))
        return true;
    for (const aliases of Object.values(CATEGORY_ALIASES)) {
        if (aliases.some((a) => normalizeQuery(a).includes(nq) || nq.includes(normalizeQuery(a)))) {
            if (categories.some((c) => aliases.some((a) => c.includes(normalizeQuery(a)))))
                return true;
        }
    }
    return false;
}
function isEligibleProvider(data) {
    if (data.isActive === false || data.active === false)
        return false;
    if (data.approvalStatus && (0, phone_verification_core_1.text)(data.approvalStatus) !== 'approved')
        return false;
    if (data.marketplaceEligible === false)
        return false;
    if (data.suspended === true || data.isSuspended === true)
        return false;
    return true;
}
function sanitizeProviderResult(id, data) {
    return {
        providerId: id,
        displayName: (0, phone_verification_core_1.text)(data.publicDisplayName ?? data.displayName ?? data.name) || 'Usta',
        profession: (0, phone_verification_core_1.text)(data.profession ?? data.specialty),
        categories: Array.isArray(data.categories) ? data.categories : [],
        city: (0, phone_verification_core_1.text)(data.city),
        district: (0, phone_verification_core_1.text)(data.district),
        rating: Number(data.rating ?? data.averageRating ?? 0) || null,
        reviewCount: Number(data.reviewCount ?? 0) || 0,
        resultType: 'provider',
    };
}
function sanitizeCategoryResult(categoryId, title) {
    return { categoryId, title, resultType: 'category' };
}
async function searchMarketplaceProvidersHandler(request) {
    (0, app_check_policy_1.observeAppCheckToken)(request, 'searchMarketplaceProviders');
    const uid = (0, phone_verification_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    await (0, abuse_rate_limit_1.assertUserRateLimit)({
        subjectId: uid,
        action: 'searchMarketplaceProviders',
        ...abuse_rate_limit_1.RATE_LIMITS.searchMarketplaceProviders,
    });
    const query = (0, phone_verification_core_1.text)(request.data?.query);
    const city = (0, phone_verification_core_1.text)(request.data?.city);
    const district = (0, phone_verification_core_1.text)(request.data?.district);
    const cursor = (0, phone_verification_core_1.text)(request.data?.cursor);
    const limit = Math.min(Math.max(Number(request.data?.limit ?? PAGE_SIZE), 1), PAGE_SIZE);
    let ref = db().collection('providers').where('approvalStatus', '==', 'approved').limit(200);
    if (city)
        ref = ref.where('city', '==', city);
    const snap = await ref.get();
    const providers = [];
    const categories = [];
    let skipped = 0;
    const start = cursor ? Number(cursor) : 0;
    for (const doc of snap.docs) {
        const data = doc.data();
        if (!isEligibleProvider(data))
            continue;
        if (district && (0, phone_verification_core_1.text)(data.district) !== district)
            continue;
        if (!matchesCategory(data, query))
            continue;
        if (skipped < start) {
            skipped++;
            continue;
        }
        if (providers.length < limit) {
            providers.push(sanitizeProviderResult(doc.id, data));
        }
    }
    if (query) {
        const nq = normalizeQuery(query);
        for (const [categoryId, aliases] of Object.entries(CATEGORY_ALIASES)) {
            if (aliases.some((a) => normalizeQuery(a).includes(nq) || nq.includes(normalizeQuery(a)))) {
                categories.push(sanitizeCategoryResult(categoryId, aliases[0]));
            }
        }
    }
    const nextCursor = providers.length === limit ? String(start + limit) : null;
    return {
        ok: true,
        providers,
        categories,
        nextCursor,
        empty: providers.length === 0 && categories.length === 0,
    };
}
exports.searchMarketplaceProviders = (0, https_1.onCall)({ region: 'us-central1' }, searchMarketplaceProvidersHandler);
