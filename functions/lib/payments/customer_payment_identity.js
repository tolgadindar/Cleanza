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
exports.setMyPaymentIdentity = void 0;
exports.setMyPaymentIdentityHandler = setMyPaymentIdentityHandler;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const provider_finance_private_1 = require("./provider_finance_private");
const customer_identity_private_1 = require("./customer_identity_private");
const db = () => admin.firestore();
function requireAuth(request) {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    return request.auth.uid;
}
/**
 * Self-service counterpart to admin/admin_operations.ts's
 * correctCustomerIdentity — that one is an admin-only stopgap for a KYC
 * screen that never existed on the customer side. Writes the same
 * users/{uid} fields iyzico_checkout.ts's required() reads (fullName,
 * identityNumber, verifiedAddress, city), scoped to the caller's own
 * document only.
 */
async function setMyPaymentIdentityHandler(request) {
    const uid = requireAuth(request);
    const input = request.data ?? {};
    const ref = db().collection('users').doc(uid);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Hesap bulunamadı.');
    const existing = snap.data() ?? {};
    // The client only asks for what is still missing, so every field falls back
    // to what is already on the account.
    const pick = (key, existingValue, message) => {
        const provided = String(input[key] ?? '').trim();
        if (provided)
            return provided;
        const current = String(existingValue ?? '').trim();
        if (!current)
            throw new https_1.HttpsError('invalid-argument', message);
        return current;
    };
    const existingParts = String(existing.fullName ?? '').trim().split(/\s+/).filter(Boolean);
    const existingLast = existingParts.length > 1 ? existingParts[existingParts.length - 1] : '';
    const existingFirst = existingParts.length > 1 ? existingParts.slice(0, -1).join(' ') : '';
    const firstName = pick('firstName', existing.firstName ?? existingFirst, 'Ad zorunludur.');
    const lastName = pick('lastName', existing.lastName ?? existingLast, 'Soyad zorunludur.');
    const identityNumber = pick('identityNumber', await (0, customer_identity_private_1.readCustomerIdentityNumber)(uid, existing), 'TC Kimlik No zorunludur.');
    const verifiedAddress = pick('verifiedAddress', existing.verifiedAddress, 'Fatura adresi zorunludur.');
    const city = pick('city', existing.city, 'Şehir zorunludur.');
    if (!/^\d{11}$/.test(identityNumber)) {
        throw new https_1.HttpsError('invalid-argument', 'TC Kimlik No 11 haneli olmalıdır.');
    }
    if (existing.isTestData !== true && !(0, provider_finance_private_1.isValidTurkishIdentityNumber)(identityNumber)) {
        throw new https_1.HttpsError('invalid-argument', 'TC Kimlik No geçersiz. Lütfen kimliğinizdeki numarayı kontrol edin.');
    }
    if (verifiedAddress.length < 10) {
        throw new https_1.HttpsError('invalid-argument', 'Fatura adresi çok kısa görünüyor, lütfen tam adres girin.');
    }
    const fullName = `${firstName} ${lastName}`.trim();
    const patch = {
        firstName,
        lastName,
        fullName,
        verifiedAddress,
        city,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    await ref.set(patch, { merge: true });
    await db()
        .collection('adminAuditEvents')
        .add({
        actorUid: uid,
        action: 'customer_self_identity_update',
        targetType: 'customer',
        targetId: uid,
        reason: 'Müşteri ödeme kimlik bilgilerini kendi ekranından girdi.',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
    })
        .catch((error) => {
        console.error('CUSTOMER_SELF_IDENTITY_AUDIT_FAILED', { uid, error });
    });
    return { ok: true };
}
exports.setMyPaymentIdentity = (0, https_1.onCall)({ enforceAppCheck: true }, setMyPaymentIdentityHandler);
