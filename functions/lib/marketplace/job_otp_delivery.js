"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OTP_ATTEMPT_WINDOW_MS = exports.MAX_OTP_ATTEMPTS = void 0;
exports.generateOtpCode = generateOtpCode;
exports.hashOtpCode = hashOtpCode;
exports.timestampMillis = timestampMillis;
exports.effectiveOtpAttempts = effectiveOtpAttempts;
exports.otpStateRef = otpStateRef;
exports.issuedOtpState = issuedOtpState;
exports.verifyStoredOtp = verifyStoredOtp;
exports.resolveCustomerPhone = resolveCustomerPhone;
exports.jobOtpSms = jobOtpSms;
exports.generateAndSendJobOtp = generateAndSendJobOtp;
/**
 * Shared real-SMS OTP delivery for job completion and team milestone
 * approval. Mirrors the hash-not-plaintext pattern already used by
 * identity/phone_otp.ts, but scoped to a job/milestone id rather than a
 * phone-verification challenge — these are a different concept (confirming
 * a specific piece of work, not proving phone ownership).
 *
 * The hash and the wrong-attempt counter live in `<job|milestone>/private/otp`.
 * No rule matches that path, so clients can neither read nor write it. They
 * must never go back onto the job / milestone doc: other users can read it (a
 * 6-digit hash is cracked in under a second) and the assigned provider can
 * write its `workflow` map.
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
/** Saatlik onay kodu deneme hakkı (kaba kuvvete karşı; 1 saat deneme yoksa sayaç sıfırlanır). */
exports.MAX_OTP_ATTEMPTS = 10;
exports.OTP_ATTEMPT_WINDOW_MS = 60 * 60 * 1000;
function timestampMillis(v) {
    if (v == null)
        return null;
    if (typeof v === 'number')
        return v;
    const t = v;
    if (typeof t.toMillis === 'function')
        return t.toMillis();
    const sec = t.seconds ?? t._seconds;
    return typeof sec === 'number' ? sec * 1000 : null;
}
/** Pencere içindeki yanlış deneme sayısı; son denemeden 1 saat geçtiyse 0. */
function effectiveOtpAttempts(state, nowMs = Date.now()) {
    const count = Number(state.otpAttemptCount ?? 0);
    if (!(count > 0))
        return 0;
    const last = timestampMillis(state.lastOtpAttemptAt);
    if (last == null || nowMs - last >= exports.OTP_ATTEMPT_WINDOW_MS)
        return 0;
    return count;
}
/** Server-only OTP state of a job or team milestone. */
function otpStateRef(ownerRef) {
    return ownerRef.collection('private').doc('otp');
}
/** Fields to merge into [otpStateRef] when a code is (re)issued. The attempt counter is kept. */
function issuedOtpState(otp) {
    return {
        otpCodeHash: otp.codeHash,
        otpSendStatus: otp.sendStatus,
        otpLastSentAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
}
/**
 * Checks a typed code and counts a wrong one, in one transaction so parallel
 * guesses cannot slip past the limit. Once locked, no code is compared, so a
 * locked caller cannot learn whether a guess was right.
 */
async function verifyStoredOtp(params) {
    const ref = otpStateRef(params.ownerRef);
    return ref.firestore.runTransaction(async (tx) => {
        const state = ((await tx.get(ref)).data() ?? {});
        const attempts = effectiveOtpAttempts(state);
        if (attempts >= exports.MAX_OTP_ATTEMPTS)
            return { outcome: 'locked', attempts };
        const storedHash = String(state.otpCodeHash ?? '').trim();
        if (storedHash && hashOtpCode(params.scopeId, params.code) === storedHash) {
            return { outcome: 'sms', attempts };
        }
        if (params.testCodes?.has(params.code))
            return { outcome: 'test', attempts };
        tx.set(ref, { otpAttemptCount: attempts + 1, lastOtpAttemptAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp() }, { merge: true });
        return { outcome: 'wrong', attempts: attempts + 1 };
    });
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
/** The usta types the code (owner decision 2026-10-07), so the customer is told to hand it over. */
function jobOtpSms(code) {
    return `Cleanza is onay kodunuz: ${code}. Isi kapatmak icin bu kodu ustaniza soyleyin.`;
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
