"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MISSING_CATEGORY_MESSAGE = exports.MISSING_LOCATION_MESSAGE = exports.DISCOVERY_UNAVAILABLE_MESSAGE = exports.UNAVAILABLE_MESSAGE = void 0;
exports.loadApprovedProviders = loadApprovedProviders;
exports.resolveServiceAvailability = resolveServiceAvailability;
exports.checkCustomerServiceAvailabilityServer = checkCustomerServiceAvailabilityServer;
const provider_match_helpers_1 = require("./provider_match_helpers");
const discovery_rules_1 = require("./discovery_rules");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const market_location_management_1 = require("../admin/market_location_management");
const usta_opening_1 = require("./usta_opening");
exports.UNAVAILABLE_MESSAGE = 'Bu bölgede bu hizmet için henüz aktif ustamız bulunmamaktadır.';
exports.DISCOVERY_UNAVAILABLE_MESSAGE = 'Bu bölgede keşif hizmeti verebilecek aktif ustamız bulunmamaktadır.';
exports.MISSING_LOCATION_MESSAGE = 'Önce hizmet konumunuzu seçin.';
exports.MISSING_CATEGORY_MESSAGE = 'Hizmet kategorisi seçilemedi.';
async function loadApprovedProviders() {
    const snap = await (0, admin_sdk_1.adminFirestore)()
        .collection('users')
        .where('providerStatus', '==', 'approved')
        .where('isProviderApproved', '==', true)
        .limit(500)
        .get();
    return snap.docs.map((doc) => ({ uid: doc.id, ...doc.data() }));
}
function categoryProbe(input) {
    return {
        categoryId: input.categoryId,
        categoryName: input.categoryName ?? input.categoryId,
        serviceId: input.serviceId,
        serviceName: input.serviceName,
        category: input.categoryName ?? input.categoryId,
        serviceType: input.serviceName ?? input.categoryName,
    };
}
async function resolveServiceAvailability(input) {
    const city = String(input.city ?? '').trim();
    const district = String(input.district ?? '').trim();
    const neighborhood = String(input.neighborhood ?? '').trim() || undefined;
    const categoryId = String(input.categoryId ?? '').trim();
    const categoryName = String(input.categoryName ?? '').trim();
    console.log('CUSTOMER_CREATE_DEBUG_LOCATION', { city, district, neighborhood });
    console.log('CUSTOMER_CREATE_DEBUG_CATEGORY', { categoryId, categoryName });
    console.log('CUSTOMER_CREATE_DEBUG_SERVICE', {
        serviceId: input.serviceId,
        serviceName: input.serviceName,
    });
    if (!categoryId && !categoryName) {
        return {
            available: false,
            requiresDiscovery: false,
            matchedProviderCount: 0,
            matchedDiscoveryProviderCount: 0,
            matchedProviderIds: [],
            reasonCode: 'missing_category',
            message: exports.MISSING_CATEGORY_MESSAGE,
        };
    }
    if (city.length < 2 || district.length < 2) {
        return {
            available: false,
            requiresDiscovery: false,
            matchedProviderCount: 0,
            matchedDiscoveryProviderCount: 0,
            matchedProviderIds: [],
            reasonCode: 'missing_location',
            message: exports.MISSING_LOCATION_MESSAGE,
        };
    }
    let categoryOverrides = input.categoryOverrides;
    if (!input.skipMarketCheck) {
        const market = await (0, market_location_management_1.resolveMarketEligibilityForAddress)({
            city,
            district,
            action: 'normal_job',
            environment: input.environment ?? 'live',
            testRunId: input.testRunId,
            sandboxReadsLiveMarket: true,
        });
        if (!market.allowed &&
            !((input.environment ?? 'live') === 'live' &&
                (await (0, usta_opening_1.openedByUsta)({
                    city,
                    district,
                    categoryId: categoryId || categoryName,
                    needsSiteVisit: (0, discovery_rules_1.requiresDiscoveryForJob)(input) || input.requiresDiscoveryHint === true,
                    categoryOverrides: market.categoryOverrides,
                })))) {
            return {
                available: false,
                requiresDiscovery: false,
                matchedProviderCount: 0,
                matchedDiscoveryProviderCount: 0,
                matchedProviderIds: [],
                reasonCode: 'market_closed',
                message: market.message,
            };
        }
        // Opened by an usta: the match below counts, not what staff set for a closed district.
        categoryOverrides = market.allowed ? market.categoryOverrides : undefined;
    }
    // Admin manuel kategori kontrolü: usta-varsa-otomatik-açılır sistemin yerini
    // alır. Override yoksa (undefined) eski otomatik davranış aynen sürer.
    const categoryOverride = categoryOverrides?.[categoryId];
    if (categoryOverride === true) {
        return {
            available: true,
            requiresDiscovery: false,
            matchedProviderCount: 0,
            matchedDiscoveryProviderCount: 0,
            matchedProviderIds: [],
            reasonCode: 'available',
        };
    }
    if (categoryOverride === false) {
        return {
            available: false,
            requiresDiscovery: false,
            matchedProviderCount: 0,
            matchedDiscoveryProviderCount: 0,
            matchedProviderIds: [],
            reasonCode: 'no_provider',
            message: exports.UNAVAILABLE_MESSAGE,
        };
    }
    const requiresDiscovery = input.requiresDiscoveryHint === true ||
        (0, discovery_rules_1.requiresDiscoveryForJob)({
            categoryId,
            categoryName,
            serviceId: input.serviceId,
            serviceName: input.serviceName,
            categoryMetadata: input.categoryMetadata,
        });
    const location = { city, district, neighborhood };
    const probe = categoryProbe(input);
    const providers = input.loadApprovedProviders
        ? await input.loadApprovedProviders()
        : await loadApprovedProviders();
    if (input.trace) {
        console.log('PROVIDER_AVAILABILITY_SCAN_STARTED', {
            totalProviders: providers.length,
            requiresDiscovery,
            location,
            probe,
        });
        for (const provider of providers) {
            const eligibleBase = requiresDiscovery
                ? (0, provider_match_helpers_1.isEligibleDiscoveryProvider)(provider)
                : (0, provider_match_helpers_1.isEligibleNormalProvider)(provider);
            const hasArea = (0, provider_match_helpers_1.providerHasServiceAreaConfigured)(provider);
            const categoryMatch = (0, provider_match_helpers_1.providerServesCategory)(provider, probe);
            const locationMatch = (0, provider_match_helpers_1.providerCoversLocation)(provider, location);
            console.log('PROVIDER_AVAILABILITY_TRACE', {
                email: provider.email ?? null,
                uid: provider.uid,
                status: provider.providerStatus ?? provider.status ?? null,
                isActive: provider.isActive ?? null,
                documentsApproved: (0, provider_match_helpers_1.documentsApproved)(provider),
                interviewApproved: (0, provider_match_helpers_1.interviewApproved)(provider),
                isDiscoveryProvider: provider.isDiscoveryProvider ?? null,
                serviceNames: provider.serviceNames ?? null,
                categoryNames: provider.categoryNames ?? null,
                serviceAreas: provider.serviceAreas ?? (0, provider_match_helpers_1.getProviderServiceAreas)(provider),
                eligibleBase,
                hasArea,
                categoryMatch,
                locationMatch,
                finalEligible: eligibleBase && hasArea && categoryMatch && locationMatch,
            });
        }
    }
    if (requiresDiscovery) {
        const discoveryProviders = providers.filter(provider_match_helpers_1.isEligibleDiscoveryProvider);
        let matching = discoveryProviders.filter((provider) => {
            if (!(0, provider_match_helpers_1.providerHasServiceAreaConfigured)(provider))
                return false;
            if (!(0, provider_match_helpers_1.providerServesCategory)(provider, probe))
                return false;
            return (0, provider_match_helpers_1.providerCoversLocation)(provider, location);
        });
        if (matching.length === 0) {
            matching = discoveryProviders.filter((provider) => {
                if (!(0, provider_match_helpers_1.providerHasServiceAreaConfigured)(provider))
                    return false;
                return (0, provider_match_helpers_1.providerCoversLocation)(provider, location);
            });
        }
        const ids = matching.map((provider) => provider.uid);
        console.log('CUSTOMER_CREATE_DEBUG_MATCHED_PROVIDERS', {
            count: ids.length,
            ids,
            requiresDiscovery: true,
        });
        if (matching.length === 0) {
            return {
                available: true,
                requiresDiscovery: true,
                matchedProviderCount: 0,
                matchedDiscoveryProviderCount: 0,
                matchedProviderIds: [],
                reasonCode: 'available',
            };
        }
        return {
            available: true,
            requiresDiscovery: true,
            matchedProviderCount: matching.length,
            matchedDiscoveryProviderCount: matching.length,
            matchedProviderIds: ids,
            reasonCode: 'available',
        };
    }
    const matching = providers.filter((provider) => {
        if (!(0, provider_match_helpers_1.isEligibleNormalProvider)(provider))
            return false;
        if (!(0, provider_match_helpers_1.providerHasServiceAreaConfigured)(provider))
            return false;
        if (!(0, provider_match_helpers_1.providerServesCategory)(provider, probe))
            return false;
        return (0, provider_match_helpers_1.providerCoversLocation)(provider, location);
    });
    const ids = matching.map((provider) => provider.uid);
    console.log('CUSTOMER_CREATE_DEBUG_MATCHED_PROVIDERS', {
        count: ids.length,
        ids,
        requiresDiscovery: false,
    });
    if (matching.length === 0) {
        if (input.sandboxAvailabilityBypass && !requiresDiscovery) {
            return {
                available: true,
                requiresDiscovery: false,
                matchedProviderCount: 0,
                matchedDiscoveryProviderCount: 0,
                matchedProviderIds: [],
                reasonCode: 'available',
            };
        }
        return {
            available: false,
            requiresDiscovery: false,
            matchedProviderCount: 0,
            matchedDiscoveryProviderCount: 0,
            matchedProviderIds: [],
            reasonCode: 'no_provider',
            message: exports.UNAVAILABLE_MESSAGE,
        };
    }
    return {
        available: true,
        requiresDiscovery: false,
        matchedProviderCount: matching.length,
        matchedDiscoveryProviderCount: 0,
        matchedProviderIds: ids,
        reasonCode: 'available',
    };
}
async function checkCustomerServiceAvailabilityServer(input) {
    console.log('CUSTOMER_AVAILABILITY_CHECK_STARTED', input);
    return resolveServiceAvailability(input);
}
