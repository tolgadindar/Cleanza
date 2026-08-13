"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkCustomerServiceAvailability = void 0;
exports.handleCheckCustomerServiceAvailability = handleCheckCustomerServiceAvailability;
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const customer_job_create_sandbox_context_1 = require("./customer_job_create_sandbox_context");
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
    const requiresDiscoveryHint = input.requiresDiscovery === true;
    const requiresDiscoveryFromRules = (0, discovery_rules_1.requiresDiscoveryForJob)({
        categoryId,
        categoryName,
        serviceId,
        serviceName,
        categoryMetadata,
    });
    const requiresDiscovery = requiresDiscoveryHint || requiresDiscoveryFromRules;
    let environment = 'live';
    let testRunId;
    let sandboxAvailabilityBypass = false;
    if (request.auth?.uid) {
        const userSnap = await (0, admin_sdk_1.adminFirestore)().collection('users').doc(request.auth.uid).get();
        const user = (userSnap.data() ?? {});
        const sandbox = (0, customer_job_create_sandbox_context_1.resolveCustomerJobCreateSandboxContext)(user, request.auth.uid, input);
        environment = sandbox.sandboxEnvironment;
        testRunId = sandbox.sandboxTestRunId;
        sandboxAvailabilityBypass = sandbox.sandboxAvailabilityBypass;
    }
    const result = await (0, resolve_service_availability_1.checkCustomerServiceAvailabilityServer)({
        city,
        district,
        neighborhood,
        categoryId: categoryId || categoryName,
        categoryName: categoryName || categoryId,
        serviceId,
        serviceName,
        categoryMetadata,
        requiresDiscoveryHint: requiresDiscovery,
        environment,
        testRunId,
        sandboxAvailabilityBypass,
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
