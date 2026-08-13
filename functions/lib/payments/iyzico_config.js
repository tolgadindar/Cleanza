"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IYZICO_CALLBACK_URL = exports.IYZICO_ENVIRONMENT = exports.IYZICO_BASE_URL = exports.IYZICO_SECRET_KEY = exports.IYZICO_API_KEY = exports.IYZICO_LIVE_BASE_URL = exports.IYZICO_SANDBOX_BASE_URL = void 0;
exports.assertIyzicoEnvironmentForRecord = assertIyzicoEnvironmentForRecord;
exports.readIyzicoConfig = readIyzicoConfig;
exports.assertIyzicoConfigured = assertIyzicoConfigured;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
exports.IYZICO_SANDBOX_BASE_URL = 'https://sandbox-api.iyzipay.com';
exports.IYZICO_LIVE_BASE_URL = 'https://api.iyzipay.com';
exports.IYZICO_API_KEY = (0, params_1.defineSecret)('IYZICO_API_KEY');
exports.IYZICO_SECRET_KEY = (0, params_1.defineSecret)('IYZICO_SECRET_KEY');
exports.IYZICO_BASE_URL = (0, params_1.defineString)('IYZICO_BASE_URL', {
    default: exports.IYZICO_SANDBOX_BASE_URL,
});
exports.IYZICO_ENVIRONMENT = (0, params_1.defineString)('IYZICO_ENVIRONMENT', {
    default: 'sandbox',
});
exports.IYZICO_CALLBACK_URL = (0, params_1.defineString)('IYZICO_CALLBACK_URL', {
    default: 'https://us-central1-cleanza-d4662.cloudfunctions.net/iyzicoPaymentCallback',
});
function assertIyzicoEnvironmentForRecord(config, isTestData, recordEnvironment) {
    const expected = isTestData ? 'sandbox' : 'live';
    if (config.environment !== expected) {
        throw new https_1.HttpsError('failed-precondition', isTestData
            ? 'Sandbox ödeme ortamı kullanıma hazır değil.'
            : 'Canlı ödeme ortamı kullanıma hazır değil.');
    }
    const stored = String(recordEnvironment ?? '').trim();
    if (stored && stored !== expected) {
        throw new https_1.HttpsError('failed-precondition', 'Ödeme ortamı doğrulanamadı.');
    }
    return expected;
}
/**
 * Reads iyzico credentials from environment / Firebase secrets only.
 * Set via `firebase functions:secrets:set` — never commit real values.
 * Defaults to sandbox; going live requires deliberately setting both
 * IYZICO_ENVIRONMENT=live and IYZICO_BASE_URL to the live endpoint (see
 * assertIyzicoConfigured — a mismatched pair is rejected, not silently
 * accepted).
 */
function readIyzicoConfig() {
    return {
        apiKey: exports.IYZICO_API_KEY.value(),
        secretKey: exports.IYZICO_SECRET_KEY.value(),
        baseUrl: exports.IYZICO_BASE_URL.value(),
        callbackUrl: exports.IYZICO_CALLBACK_URL.value(),
        environment: exports.IYZICO_ENVIRONMENT.value() === 'live' ? 'live' : 'sandbox',
    };
}
function assertIyzicoConfigured(config) {
    const validSandbox = config.baseUrl === exports.IYZICO_SANDBOX_BASE_URL && config.environment === 'sandbox';
    const validLive = config.baseUrl === exports.IYZICO_LIVE_BASE_URL && config.environment === 'live';
    if (!config.apiKey ||
        !config.secretKey ||
        !config.callbackUrl ||
        (!validSandbox && !validLive)) {
        throw new https_1.HttpsError('failed-precondition', 'Ödeme servisi henüz yapılandırılmadı.');
    }
}
