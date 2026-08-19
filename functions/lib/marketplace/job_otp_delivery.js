"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateOtpCode = generateOtpCode;
exports.hashOtpCode = hashOtpCode;
exports.resolveCustomerPhone = resolveCustomerPhone;
exports.generateAndSendJobOtp = generateAndSendJobOtp;
/**
 * Shared real-SMS OTP delivery for job completion and team milestone
 * approval. Mirrors the hash-not-plaintext pattern already used by
 * identity/phone_otp.ts, but scoped to a job/milestone id rather than a
 * phone-verification challenge — these are a different concept (confirming
 * a specific piece of work, not proving phone ownership) so they get their
 * own small collection-free storage (hash lives directly on the job /
 * milestone doc) instead of reusing phoneOtpChallenges.
 */
const crypto_1 = require("crypto");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const sms_provider_1 = require("../notifications/sms_provider");
const db = () => (0, admin_sdk_1.adminFirestore)();
function generateOtpCode() {
    return String((0, crypto_1.randomInt)(100000, 1000000));
}
/** scopeId should be stable and unique per job/milestone (e.g. jobId, or `${teamProjectId}_${milestoneId}`). */
function hashOtpCode(scopeId, code) {
    return (0, crypto_1.createHash)('sha256').update(`${scopeId}:${code}`).digest('hex');
}
async function resolveCustomerPhone(customerId) {
    const snap = await db().collection('users').doc(customerId).get();
    const data = snap.data();
    const phone = data?.phoneNumberE164 ??
        data?.phoneNumber ??
        null;
    const trimmed = phone?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : null;
}
/**
 * Generates a fresh code, sends it via SMS, and returns only the hash to
 * persist — callers must never store the plaintext code.
 */
async function generateAndSendJobOtp(params) {
    const phone = await resolveCustomerPhone(params.customerId);
    const code = generateOtpCode();
    const codeHash = hashOtpCode(params.scopeId, code);
    if (!phone) {
        console.warn('JOB_OTP_NO_PHONE', { scopeId: params.scopeId, customerId: params.customerId });
        return { codeHash, sendStatus: 'no_phone' };
    }
    const result = await (0, sms_provider_1.sendSmsNotification)({ toPhone: phone, message: params.message(code) });
    if (result.status === 'sent') {
        return { codeHash, sendStatus: 'sent' };
    }
    console.warn('JOB_OTP_SEND_FAILED', {
        scopeId: params.scopeId,
        customerId: params.customerId,
        status: result.status,
        errorCode: result.errorCode,
    });
    return { codeHash, sendStatus: result.status === 'config_missing' ? 'config_missing' : 'failed' };
}
