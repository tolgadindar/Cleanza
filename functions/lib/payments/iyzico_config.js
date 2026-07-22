"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IYZICO_CALLBACK_URL = exports.IYZICO_ENVIRONMENT = exports.IYZICO_BASE_URL = exports.IYZICO_SECRET_KEY = exports.IYZICO_API_KEY = void 0;
exports.readIyzicoConfig = readIyzicoConfig;
exports.assertIyzicoConfigured = assertIyzicoConfigured;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
exports.IYZICO_API_KEY = (0, params_1.defineSecret)('IYZICO_API_KEY');
exports.IYZICO_SECRET_KEY = (0, params_1.defineSecret)('IYZICO_SECRET_KEY');
exports.IYZICO_BASE_URL = (0, params_1.defineString)('IYZICO_BASE_URL', {
    default: 'https://sandbox-api.iyzipay.com',
});
exports.IYZICO_ENVIRONMENT = (0, params_1.defineString)('IYZICO_ENVIRONMENT', {
    default: 'sandbox',
});
exports.IYZICO_CALLBACK_URL = (0, params_1.defineString)('IYZICO_CALLBACK_URL', {
    default: 'https://us-central1-cleanza-d4662.cloudfunctions.net/iyzicoPaymentCallback',
});
/**
 * Reads iyzico credentials from environment / Firebase secrets only.
 * TODO: Set via `firebase functions:secrets:set` — never commit real values.
 */
function readIyzicoConfig() {
    return {
        apiKey: exports.IYZICO_API_KEY.value(),
        secretKey: exports.IYZICO_SECRET_KEY.value(),
        baseUrl: exports.IYZICO_BASE_URL.value(),
        callbackUrl: exports.IYZICO_CALLBACK_URL.value(),
        environment: 'sandbox',
    };
}
function assertIyzicoConfigured(config) {
    if (!config.apiKey ||
        !config.secretKey ||
        !config.callbackUrl ||
        config.baseUrl !== 'https://sandbox-api.iyzipay.com' ||
        exports.IYZICO_ENVIRONMENT.value() !== 'sandbox') {
        throw new https_1.HttpsError('failed-precondition', 'Ödeme servisi henüz yapılandırılmadı.');
    }
}
