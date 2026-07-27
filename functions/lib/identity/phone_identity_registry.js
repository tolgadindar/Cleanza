"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.auditPhoneIdentityConflicts = exports.claimVerifiedPhone = void 0;
exports.phoneIdentityKey = phoneIdentityKey;
exports.claimVerifiedPhoneIdentity = claimVerifiedPhoneIdentity;
exports.releasePhoneIdentityClaim = releasePhoneIdentityClaim;
exports.auditLegacyPhoneDuplicates = auditLegacyPhoneDuplicates;
exports.claimVerifiedPhoneHandler = claimVerifiedPhoneHandler;
exports.auditPhoneIdentityConflictsHandler = auditPhoneIdentityConflictsHandler;
/**
 * Phase 20 P1 — One verified phone → one primary identity (transactional claim).
 */
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const app_check_policy_1 = require("../security/app_check_policy");
const phone_verification_core_1 = require("./phone_verification_core");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const db = () => (0, admin_sdk_1.adminFirestore)();
function phoneIdentityKey(phoneE164) {
    return (0, crypto_1.createHash)('sha256').update(phoneE164).digest('hex');
}
async function claimVerifiedPhoneIdentity(args) {
    const phone = (0, phone_verification_core_1.normalizePhoneE164)(args.phoneE164);
    if (!phone || !(0, phone_verification_core_1.isValidTurkishMobileE164)(phone)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçerli bir telefon numarası gerekli.');
    }
    const key = phoneIdentityKey(phone);
    const ref = db().collection('phone_identity_claims').doc(key);
    await db().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists) {
            const owner = (0, phone_verification_core_1.text)(snap.data()?.uid);
            if (owner && owner !== args.uid) {
                throw new https_1.HttpsError('already-exists', 'Bu telefon numarası başka bir hesaba bağlı. Destek ile iletişime geçin.', { reasonCode: 'phone_identity_conflict' });
            }
        }
        tx.set(ref, {
            phoneKey: key,
            uid: args.uid,
            phoneLast4: phone.slice(-4),
            roles: args.roles ?? ['customer'],
            status: 'active',
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
            claimedAt: snap.exists ? snap.data()?.claimedAt ?? firestore_1.FieldValue.serverTimestamp() : firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true });
    });
    return { ok: true, claimId: key };
}
async function releasePhoneIdentityClaim(uid, phoneE164) {
    const phone = (0, phone_verification_core_1.normalizePhoneE164)(phoneE164);
    if (!phone)
        return;
    const key = phoneIdentityKey(phone);
    const ref = db().collection('phone_identity_claims').doc(key);
    await db().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists)
            return;
        if ((0, phone_verification_core_1.text)(snap.data()?.uid) !== uid)
            return;
        tx.set(ref, {
            status: 'released',
            releasedAt: firestore_1.FieldValue.serverTimestamp(),
            uid: firestore_1.FieldValue.delete(),
        }, { merge: true });
    });
}
async function auditLegacyPhoneDuplicates() {
    const snap = await db().collection('phone_identity_claims').where('status', '==', 'active').limit(500).get();
    const byPhone = new Map();
    for (const doc of snap.docs) {
        const uid = (0, phone_verification_core_1.text)(doc.data().uid);
        if (!uid)
            continue;
        const arr = byPhone.get(doc.id) ?? [];
        arr.push(uid);
        byPhone.set(doc.id, arr);
    }
    const duplicateGroups = [...byPhone.entries()]
        .filter(([, uids]) => uids.length > 1)
        .map(([phoneKey, uids]) => ({ phoneKey, uids }));
    return { duplicateGroups, totalClaims: snap.size };
}
async function claimVerifiedPhoneHandler(request) {
    (0, app_check_policy_1.observeAppCheckToken)(request, 'claimVerifiedPhone');
    const uid = (0, phone_verification_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    await (0, abuse_rate_limit_1.assertUserRateLimit)({
        subjectId: uid,
        action: 'claimVerifiedPhone',
        ...abuse_rate_limit_1.RATE_LIMITS.claimVerifiedPhone,
    });
    const phoneE164 = (0, phone_verification_core_1.text)(request.data?.phoneE164) || (0, phone_verification_core_1.normalizePhoneE164)(request.auth?.token?.phone_number);
    const roles = Array.isArray(request.data?.roles)
        ? request.data.roles.map((r) => (0, phone_verification_core_1.text)(r)).filter(Boolean)
        : undefined;
    return claimVerifiedPhoneIdentity({ uid, phoneE164: phoneE164, roles });
}
async function auditPhoneIdentityConflictsHandler(request) {
    const uid = (0, phone_verification_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    return auditLegacyPhoneDuplicates();
}
exports.claimVerifiedPhone = (0, https_1.onCall)({ region: 'us-central1' }, claimVerifiedPhoneHandler);
exports.auditPhoneIdentityConflicts = (0, https_1.onCall)({ region: 'us-central1' }, auditPhoneIdentityConflictsHandler);
