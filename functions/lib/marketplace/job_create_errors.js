"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.throwJobCreateError = throwJobCreateError;
exports.jobCreateContext = jobCreateContext;
const https_1 = require("firebase-functions/v2/https");
function throwJobCreateError(httpCode, details) {
    throw new https_1.HttpsError(httpCode, details.message, details);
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
