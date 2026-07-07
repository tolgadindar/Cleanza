"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendSmsNotification = sendSmsNotification;
exports.isSmsConfigured = isSmsConfigured;
function isDisabledOrMissing(value) {
    if (!value)
        return true;
    const normalized = value.trim().toLowerCase();
    return (normalized.length === 0 ||
        normalized === 'disabled' ||
        normalized === 'false' ||
        normalized === 'none' ||
        normalized === 'null');
}
function readSmsConfig() {
    const provider = (process.env.SMS_PROVIDER ?? '').trim();
    const apiKey = (process.env.SMS_API_KEY ?? '').trim();
    const apiSecret = (process.env.SMS_API_SECRET ?? '').trim();
    const sender = (process.env.SMS_SENDER ?? '').trim();
    if (isDisabledOrMissing(provider) ||
        isDisabledOrMissing(apiKey) ||
        isDisabledOrMissing(apiSecret) ||
        isDisabledOrMissing(sender)) {
        return null;
    }
    return { provider, apiKey, apiSecret, sender };
}
const SMS_NOT_CONFIGURED = {
    status: 'config_missing',
    errorCode: 'sms_provider_not_configured',
    reason: 'sms_provider_not_configured',
    errorMessage: 'SMS provider not configured',
    providerMessage: 'SMS provider not configured',
};
async function sendSmsNotification(params) {
    console.log('NOTIFICATION_SMS_SEND_STARTED', {
        toPhone: params.toPhone.replace(/\d(?=\d{4})/g, '*'),
    });
    const config = readSmsConfig();
    if (!config) {
        console.log('NOTIFICATION_CONFIG_MISSING', {
            channel: 'sms',
            reason: 'sms_provider_not_configured',
        });
        return SMS_NOT_CONFIGURED;
    }
    // Real HTTP adapters are not connected yet — treat as not configured, not failed.
    console.log('NOTIFICATION_CONFIG_MISSING', {
        channel: 'sms',
        reason: 'sms_provider_not_configured',
        provider: config.provider,
    });
    return SMS_NOT_CONFIGURED;
}
function isSmsConfigured() {
    return readSmsConfig() != null;
}
