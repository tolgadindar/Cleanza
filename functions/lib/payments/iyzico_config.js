"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readIyzicoConfig = readIyzicoConfig;
exports.assertIyzicoConfigured = assertIyzicoConfigured;
const https_1 = require("firebase-functions/v2/https");
/**
 * Reads iyzico credentials from environment / Firebase secrets only.
 * TODO: Set via `firebase functions:secrets:set` — never commit real values.
 */
function readIyzicoConfig() {
    return {
        apiKey: process.env.IYZICO_API_KEY ?? '',
        secretKey: process.env.IYZICO_SECRET_KEY ?? '',
        baseUrl: process.env.IYZICO_BASE_URL ?? 'https://sandbox-api.iyzipay.com',
        callbackUrl: process.env.IYZICO_CALLBACK_URL ?? '',
    };
}
function assertIyzicoConfigured(config) {
    if (!config.apiKey || !config.secretKey || !config.callbackUrl) {
        throw new https_1.HttpsError('failed-precondition', 'Ödeme servisi henüz yapılandırılmadı.');
    }
}
