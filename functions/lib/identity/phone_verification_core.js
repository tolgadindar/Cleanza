"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.text = text;
exports.normalizePhoneE164 = normalizePhoneE164;
exports.isValidTurkishMobileE164 = isValidTurkishMobileE164;
exports.loadTrustedPhoneState = loadTrustedPhoneState;
exports.assertCustomerCanPublishJob = assertCustomerCanPublishJob;
exports.assertProviderCanSubmitOffer = assertProviderCanSubmitOffer;
/**
 * Phase 20 P1 — Server-authoritative phone verification (never trust client flags).
 */
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
function text(value) {
    return String(value ?? '').trim();
}
/** Normalize Turkish mobile numbers to E.164 (+90...). */
function normalizePhoneE164(raw) {
    const input = text(raw).replace(/[\s().-]/g, '');
    if (!input)
        return null;
    let digits = input;
    if (digits.startsWith('+')) {
        digits = digits.slice(1);
    }
    else if (digits.startsWith('00')) {
        digits = digits.slice(2);
    }
    if (digits.startsWith('90') && digits.length === 12) {
        return `+${digits}`;
    }
    if (digits.startsWith('0') && digits.length === 11) {
        return `+90${digits.slice(1)}`;
    }
    if (digits.length === 10 && digits.startsWith('5')) {
        return `+90${digits}`;
    }
    if (input.startsWith('+') && digits.length >= 10) {
        return `+${digits}`;
    }
    return null;
}
function isValidTurkishMobileE164(phone) {
    if (!phone)
        return false;
    return /^\+905\d{9}$/.test(phone);
}
function toMs(value) {
    if (!value)
        return null;
    if (value instanceof firestore_1.Timestamp)
        return value.toDate().getTime();
    const d = new Date(String(value));
    return Number.isNaN(d.getTime()) ? null : d.getTime();
}
async function loadTrustedPhoneState(uid, authPhone) {
    const snap = await db().collection('users').doc(uid).get();
    const user = (snap.data() ?? {});
    const docPhone = normalizePhoneE164(user.phoneNumberE164 ?? user.phoneNumber);
    const authNormalized = normalizePhoneE164(authPhone);
    const docVerified = user.phoneVerified === true || user.phoneVerifiedAt != null;
    const authTrusted = authNormalized != null &&
        isValidTurkishMobileE164(authNormalized) &&
        (docPhone == null || docPhone === authNormalized);
    const verified = docVerified || authTrusted;
    const phone = docPhone ?? (authTrusted ? authNormalized : null);
    return {
        uid,
        phoneVerified: verified,
        phoneNumberE164: phone,
        phoneVerifiedAt: toMs(user.phoneVerifiedAt)
            ? new Date(toMs(user.phoneVerifiedAt)).toISOString()
            : null,
        source: docVerified ? 'user_doc' : authTrusted ? 'auth_phone' : 'unverified',
    };
}
async function assertCustomerCanPublishJob(uid, authPhone, opts) {
    const state = await loadTrustedPhoneState(uid, authPhone);
    if (!state.phoneVerified) {
        throw new https_1.HttpsError('failed-precondition', opts?.isEmergency
            ? 'Acil talepler için de telefon doğrulaması gereklidir.'
            : 'İlk iş talebinizi yayınlamadan önce telefon numaranızı doğrulayın.', { reasonCode: 'phone_verification_required' });
    }
    return state;
}
async function assertProviderCanSubmitOffer(uid, authPhone) {
    const state = await loadTrustedPhoneState(uid, authPhone);
    if (!state.phoneVerified) {
        throw new https_1.HttpsError('failed-precondition', 'İlk teklifinizi göndermeden önce telefon numaranızı doğrulayın.', { reasonCode: 'provider_phone_verification_required' });
    }
    return state;
}
