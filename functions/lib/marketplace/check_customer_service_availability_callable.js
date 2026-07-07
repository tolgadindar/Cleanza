"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkCustomerServiceAvailability = void 0;
exports.handleCheckCustomerServiceAvailability = handleCheckCustomerServiceAvailability;
const https_1 = require("firebase-functions/v2/https");
const discovery_rules_1 = require("./discovery_rules");
const resolve_service_availability_1 = require("./resolve_service_availability");
async function handleCheckCustomerServiceAvailability(request) {
    const input = (request.data ?? {});
    const city = String(input.city ?? '').trim();
    const district = String(input.district ?? '').trim();
    const neighborhood = String(input.neighborhood ?? '').trim() || undefined;
    const categoryId = String(input.categoryId ?? '').trim();
    const categoryName = String(input.categoryName ?? '').trim();
    const serviceId = String(input.serviceId ?? '').trim() || undefined;
    const serviceName = String(input.serviceName ?? '').trim() || undefined;
    const categoryMetadata = input.categoryMetadata && typeof input.categoryMetadata === 'object'
        ? input.categoryMetadata
        : null;
    const requiresDiscovery = input.requiresDiscovery === true ||
        (0, discovery_rules_1.requiresDiscoveryForJob)({
            categoryId,
            categoryName,
            serviceId,
            serviceName,
            categoryMetadata,
        });
    const result = await (0, resolve_service_availability_1.checkCustomerServiceAvailabilityServer)({
        city,
        district,
        neighborhood,
        categoryId: categoryId || categoryName,
        categoryName: categoryName || categoryId,
        serviceId,
        serviceName,
        categoryMetadata,
    });
    return {
        available: result.available,
        requiresDiscovery: result.requiresDiscovery || requiresDiscovery,
        matchedProviderCount: result.matchedProviderCount,
        matchedDiscoveryProviderCount: result.matchedDiscoveryProviderCount,
        matchedProviderIds: result.matchedProviderIds,
        reasonCode: result.reasonCode,
        message: result.message,
    };
}
exports.checkCustomerServiceAvailability = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    try {
        return await handleCheckCustomerServiceAvailability(request);
    }
    catch (error) {
        if (error instanceof https_1.HttpsError)
            throw error;
        console.error('checkCustomerServiceAvailability failed', error);
        throw new https_1.HttpsError('internal', 'Hizmet uygunluğu kontrol edilemedi. Lütfen tekrar deneyin.');
    }
});
