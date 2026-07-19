"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.throwJobCreateError = throwJobCreateError;
exports.jobCreateContext = jobCreateContext;
const https_1 = require("firebase-functions/v2/https");
function throwJobCreateError(httpCode, details) {
    const clientDetails = {
        reasonCode: details.reasonCode,
        message: details.message,
    };
    // Keep full diagnostics in server logs only (redact obvious secrets).
    console.log('JOB_CREATE_ERROR', {
        httpCode,
        reasonCode: details.reasonCode,
        message: details.message,
        debug: details.debug ?? null,
        cityLen: details.city?.length ?? 0,
        districtLen: details.district?.length ?? 0,
        categoryId: details.categoryId ?? null,
        serviceId: details.serviceId ?? null,
        matchedProviderCount: details.matchedProviderCount ?? null,
    });
    throw new https_1.HttpsError(httpCode, details.message, clientDetails);
}
function jobCreateContext(input) {
    return {
        city: String(input.city ?? '').trim(),
        district: String(input.district ?? '').trim(),
        neighborhood: String(input.neighborhood ?? '').trim(),
        categoryId: String(input.categoryId ?? '').trim(),
        categoryName: String(input.categoryName ?? input.category ?? '').trim(),
        serviceId: String(input.serviceId ?? '').trim(),
        serviceName: String(input.serviceName ?? input.serviceType ?? '').trim(),
    };
}
