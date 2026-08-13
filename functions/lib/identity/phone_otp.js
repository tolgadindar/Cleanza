"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyPhoneOtp = exports.sendPhoneOtp = exports.PHONE_OTP_VERIFIED_TTL_MS = exports.PHONE_OTP_VERIFIED_COLLECTION = void 0;
exports.sendPhoneOtpHandler = sendPhoneOtpHandler;
exports.verifyPhoneOtpHandler = verifyPhoneOtpHandler;
/**
 * Server-driven phone OTP for registration, sent via the real SMS provider
 * (Netgsm — see notifications/sms_provider.ts). Turkish carriers routinely
 * filter Firebase's default phone-auth SMS, so this is the real path for
 * verifying a real (non-test) phone number before an account is created.
 *
 * Verification proof (`phoneOtpVerified/{phone}`) is server-write-only —
 * firestore.rules must deny client writes to that collection so a client
 * can never forge a verified phone without actually receiving the code.
 */
const admin = __importStar(require("firebase-admin"));
const crypto_1 = require("crypto");
const https_1 = require("firebase-functions/v2/https");
const phone_verification_core_1 = require("./phone_verification_core");
const sms_provider_1 = require("../notifications/sms_provider");
const notification_secrets_1 = require("../notifications/notification_secrets");
const phone_identity_registry_1 = require("./phone_identity_registry");
const db = () => admin.firestore();
const CHALLENGE_COLLECTION = 'phoneOtpChallenges';
exports.PHONE_OTP_VERIFIED_COLLECTION = 'phoneOtpVerified';
const OTP_TTL_MS = 5 * 60 * 1000;
exports.PHONE_OTP_VERIFIED_TTL_MS = 30 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;
function hashCode(phone, code) {
    return (0, crypto_1.createHash)('sha256').update(`${phone}:${code}`).digest('hex');
}
async function sendPhoneOtpHandler(request) {
    const phone = (0, phone_verification_core_1.normalizePhoneE164)(request.data?.phone);
    if (!phone || !(0, phone_verification_core_1.isValidTurkishMobileE164)(phone)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçerli bir telefon numarası girin.');
    }
    const ref = db().collection(CHALLENGE_COLLECTION).doc(phone);
    const now = Date.now();
    const existing = await ref.get();
    if (existing.exists) {
        const createdAtMs = existing.data()?.createdAt?.toMillis() ?? 0;
        if (now - createdAtMs < RESEND_COOLDOWN_MS) {
            throw new https_1.HttpsError('resource-exhausted', 'Lütfen tekrar denemeden önce biraz bekleyin.');
        }
    }
    const code = String((0, crypto_1.randomInt)(100000, 1000000));
    // SMS gönderimi başarısız olursa bekleme kilidini hiç yazmıyoruz — aksi
    // halde yapılandırma/ağ hatası kullanıcıyı 60 saniye boyunca "resource-
    // exhausted" hatasının arkasına gizler ve gerçek hatayı hiç göremez.
    const result = await (0, sms_provider_1.sendSmsNotification)({
        toPhone: phone,
        message: `Cleanza dogrulama kodunuz: ${code}. Kod 5 dakika gecerlidir.`,
    });
    if (result.status === 'failed') {
        throw new https_1.HttpsError('unavailable', 'SMS gönderilemedi. Lütfen tekrar deneyin.');
    }
    if (result.status === 'config_missing') {
        throw new https_1.HttpsError('failed-precondition', 'SMS servisi henüz yapılandırılmadı.');
    }
    await ref.set({
        phone,
        codeHash: hashCode(phone, code),
        attempts: 0,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        expiresAt: admin.firestore.Timestamp.fromMillis(now + OTP_TTL_MS),
    });
    return { ok: true };
}
async function verifyPhoneOtpHandler(request) {
    const phone = (0, phone_verification_core_1.normalizePhoneE164)(request.data?.phone);
    const code = String(request.data?.code ?? '').trim();
    if (!phone || !code)
        throw new https_1.HttpsError('invalid-argument', 'Telefon ve kod zorunludur.');
    const ref = db().collection(CHALLENGE_COLLECTION).doc(phone);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('failed-precondition', 'Önce doğrulama kodu isteyin.');
    const data = snap.data() ?? {};
    const attempts = Number(data.attempts ?? 0);
    if (attempts >= MAX_ATTEMPTS) {
        throw new https_1.HttpsError('resource-exhausted', 'Deneme limiti aşıldı. Yeni kod isteyin.');
    }
    const expiresAtMs = data.expiresAt?.toMillis() ?? 0;
    if (Date.now() > expiresAtMs) {
        throw new https_1.HttpsError('failed-precondition', 'Kodun süresi doldu. Yeni kod isteyin.');
    }
    if (data.codeHash !== hashCode(phone, code)) {
        await ref.update({ attempts: admin.firestore.FieldValue.increment(1) });
        throw new https_1.HttpsError('invalid-argument', 'Kod hatalı.');
    }
    const now = Date.now();
    const uid = String(request.auth?.uid ?? '').trim();
    if (uid) {
        await (0, phone_identity_registry_1.claimVerifiedPhoneIdentity)({ uid, phoneE164: phone, roles: ['customer'] });
        const userRef = db().collection('users').doc(uid);
        const providerRef = db().collection('providers').doc(uid);
        const provider = await providerRef.get();
        const verifiedFields = {
            phoneNumber: phone,
            phoneNumberE164: phone,
            phoneVerified: true,
            phoneVerificationRequired: false,
            phoneVerifiedAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        };
        const batch = db().batch();
        batch.set(userRef, verifiedFields, { merge: true });
        if (provider.exists)
            batch.set(providerRef, verifiedFields, { merge: true });
        batch.delete(ref);
        await batch.commit();
    }
    else {
        await ref.delete();
        await db()
            .collection(exports.PHONE_OTP_VERIFIED_COLLECTION)
            .doc(phone)
            .set({
            phone,
            verifiedAt: admin.firestore.FieldValue.serverTimestamp(),
            expiresAt: admin.firestore.Timestamp.fromMillis(now + exports.PHONE_OTP_VERIFIED_TTL_MS),
        });
    }
    return { ok: true, phone };
}
exports.sendPhoneOtp = (0, https_1.onCall)({ secrets: [...notification_secrets_1.NOTIFICATION_SMS_SECRETS] }, sendPhoneOtpHandler);
exports.verifyPhoneOtp = (0, https_1.onCall)(verifyPhoneOtpHandler);
