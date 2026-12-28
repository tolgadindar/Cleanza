"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.auditPhoneIdentityConflicts = exports.claimVerifiedPhone = exports.SEPARATE_BUYER_ACCOUNTS_COLLECTION = void 0;
exports.phoneIdentityKey = phoneIdentityKey;
exports.separateBuyerUid = separateBuyerUid;
exports.isSeparateBuyerUid = isSeparateBuyerUid;
exports.separateBuyerOwnerUid = separateBuyerOwnerUid;
exports.isPhoneClaimProven = isPhoneClaimProven;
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
/**
 * A staff member or an approved usta who buys on the product page does it from
 * a separate customer account: one SMS code must never open the staff or usta
 * account itself. This server-only collection says whose buyer account a uid is
 * (`{ uid, ownerUid, ownerKind, phoneKey, phoneLast4 }`, document id = the
 * buyer uid). The phone claim above stays with the owner's account.
 */
exports.SEPARATE_BUYER_ACCOUNTS_COLLECTION = 'separate_buyer_accounts';
/** Always the same buyer account for the same phone and owner account. */
function separateBuyerUid(phoneE164, ownerUid) {
    const digest = (0, crypto_1.createHash)('sha256')
        .update(`separate_buyer:${phoneIdentityKey(phoneE164)}:${ownerUid}`)
        .digest('hex');
    return `sb_${digest.slice(0, 25)}`;
}
/**
 * Whether a uid is somebody's separate buyer account. Its profile carries the
 * same phone as the owner's own profile, so a lookup of "the account with this
 * phone" must skip it. Told by the uid, which only the server chooses: the
 * profile is the account holder's to write.
 */
function isSeparateBuyerUid(uid) {
    return /^sb_[0-9a-f]{25}$/.test(uid);
}
/** The usta or staff account behind a separate customer account, from the server-only record; '' for anyone else. */
async function separateBuyerOwnerUid(uid) {
    if (!isSeparateBuyerUid(uid))
        return '';
    const link = await db().collection(exports.SEPARATE_BUYER_ACCOUNTS_COLLECTION).doc(uid).get();
    return (0, phone_verification_core_1.text)(link.data()?.ownerUid);
}
/**
 * Whether the account a phone claim names has really proven the number. A
 * claim written after an SMS code carries `proven`. Older claims do not, and
 * some of those were written by claimVerifiedPhone for a number that was only
 * typed in; they count when the account's sign-in record holds the phone or
 * its profile was marked verified for this same number (`phoneProvenBeforeEmail`
 * is such a mark too: the number was proven, and only waits to be verified
 * again from inside the account).
 */
function isPhoneClaimProven(args) {
    if (args.claim?.proven === true)
        return true;
    if (args.authPhone && args.authPhone === args.phone)
        return true;
    const profilePhone = (0, phone_verification_core_1.text)(args.user?.phoneNumberE164) || (0, phone_verification_core_1.text)(args.user?.phoneNumber);
    const marked = args.user?.phoneVerified === true || args.user?.phoneProvenBeforeEmail === true;
    return marked && profilePhone === args.phone;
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
            ...(args.proven ? { proven: true, provenAt: firestore_1.FieldValue.serverTimestamp() } : {}),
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
    // This call carries no SMS proof, so it never ties a number to an account:
    // it used to, and the guest sign-in then let the number's real holder into
    // whoever had typed it first. A number is tied only by verifyPhoneOtp. What
    // is left is a refresh of a claim this account already holds.
    const phone = (0, phone_verification_core_1.normalizePhoneE164)((0, phone_verification_core_1.text)(request.data?.phoneE164) || request.auth?.token?.phone_number);
    const key = phone ? phoneIdentityKey(phone) : '';
    const held = key ? await db().collection('phone_identity_claims').doc(key).get() : null;
    if (!phone || !held?.exists || (0, phone_verification_core_1.text)(held.data()?.uid) !== uid) {
        throw new https_1.HttpsError('failed-precondition', 'Telefon numarası SMS koduyla doğrulanınca hesabınıza bağlanır.', {
            reasonCode: 'phone_proof_required',
        });
    }
    return { ok: true, claimId: key };
}
async function auditPhoneIdentityConflictsHandler(request) {
    const uid = (0, phone_verification_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    return auditLegacyPhoneDuplicates();
}
exports.claimVerifiedPhone = (0, https_1.onCall)({ region: 'us-central1' }, claimVerifiedPhoneHandler);
exports.auditPhoneIdentityConflicts = (0, https_1.onCall)({ region: 'us-central1' }, auditPhoneIdentityConflictsHandler);
