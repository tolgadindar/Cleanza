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
exports.FORM_ACCOUNTS_PER_DAY = exports.PROVIDER_FORM_SIGNUP_SOURCE = void 0;
exports.normalizeEmail = normalizeEmail;
exports.isProviderProfile = isProviderProfile;
exports.authUserOrNull = authUserOrNull;
exports.findAccount = findAccount;
exports.openProviderAccountForLead = openProviderAccountForLead;
exports.settleEmailOnPhoneProof = settleEmailOnPhoneProof;
exports.numberPredatesEmailOwner = numberPredatesEmailOwner;
exports.onPhoneVerifiedInSession = onPhoneVerifiedInSession;
exports.releaseUnprovenFormPhone = releaseUnprovenFormPhone;
/**
 * Usta application form = usta account (owner, 2026-12-10).
 *
 * The public form gives name, phone and e-mail. The server opens the Firebase
 * Auth user and a pending usta profile at once, with no password and no
 * session: the only ways in are an SMS code to that phone or Google sign-in
 * with that e-mail, and both reach the same uid.
 *
 * Neither the phone nor the e-mail is proven at that moment, so:
 *  - an account that already exists is never written to; the lead is linked;
 *  - Google sign-in on an unverified e-mail makes Firebase drop the phone from
 *    the account, so a stranger's number does not stay attached;
 *  - an SMS sign-in must not keep an e-mail the SMS holder did not type
 *    (settleEmailOnPhoneProof), or whoever owns that address could get in later;
 *  - a number proven by SMS elsewhere leaves the unused form account
 *    (releaseUnprovenFormPhone).
 */
const admin = __importStar(require("firebase-admin"));
const incomplete_signups_1 = require("../admin/incomplete_signups");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const phone_identity_registry_1 = require("./phone_identity_registry");
const db = () => admin.firestore();
exports.PROVIDER_FORM_SIGNUP_SOURCE = 'provider_lead_form';
/** Ceiling on accounts the public form may open per day, whoever is calling. */
exports.FORM_ACCOUNTS_PER_DAY = 60;
const EMAIL_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;
/** Lower-cased address, or '' when it is not a usable e-mail. */
function normalizeEmail(raw) {
    const email = String(raw ?? '').trim().toLowerCase();
    return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : '';
}
function isProviderProfile(userData) {
    if (!userData)
        return false;
    const roles = Array.isArray(userData.roles) ? userData.roles : [];
    return userData.userType === 'provider' || userData.isProvider === true || roles.includes('provider');
}
/** A form account whose phone nobody has proven by SMS yet. */
function isUnprovenFormAccount(userData) {
    return userData?.signupSource === exports.PROVIDER_FORM_SIGNUP_SOURCE && userData.phoneVerified !== true;
}
function errorCode(error) {
    return String(error?.code ?? '');
}
async function authUserOrNull(read) {
    try {
        return await read();
    }
    catch (error) {
        if (errorCode(error) === 'auth/user-not-found')
            return null;
        throw error;
    }
}
/** The account that already has this phone or (when given) this e-mail. */
async function findAccount(phone, email = '') {
    const claim = await db().collection('phone_identity_claims').doc((0, phone_identity_registry_1.phoneIdentityKey)(phone)).get();
    const claimed = claim.data()?.status === 'active' ? String(claim.data()?.uid ?? '') : '';
    if (claimed)
        return claimed;
    const byPhone = await authUserOrNull(() => admin.auth().getUserByPhoneNumber(phone));
    if (byPhone)
        return byPhone.uid;
    if (email) {
        const byEmail = await authUserOrNull(() => admin.auth().getUserByEmail(email));
        if (byEmail)
            return byEmail.uid;
    }
    const byProfile = await db().collection('users').where('phoneNumber', '==', phone).limit(5).get();
    // Never somebody's separate buyer account: it has the owner's phone on its profile too.
    return byProfile.docs.find((doc) => !(0, phone_identity_registry_1.isSeparateBuyerUid)(doc.id))?.id ?? null;
}
async function linkLeadTo(uid) {
    const [userSnap, staffSnap] = await Promise.all([
        db().collection('users').doc(uid).get(),
        db().collection('staff').doc(uid).get(),
    ]);
    const user = userSnap.exists ? userSnap.data() : undefined;
    if (!staffSnap.exists && isProviderProfile(user)) {
        return {
            outcome: 'linked',
            leadPatch: { status: 'registered', registeredUid: uid, registeredAt: new Date() },
        };
    }
    // Staff, customer or half-finished account: it gets no usta role from a
    // public form. The lead stays "new" so a person handles it.
    return {
        outcome: 'needs_staff',
        leadPatch: {
            accountUid: uid,
            accountConflict: staffSnap.exists ? 'staff' : user ? 'customer' : 'no_profile',
        },
    };
}
/**
 * Opens the usta account for a form application, or links the lead to the
 * account that already has this phone or e-mail. Safe to call again.
 * `fullName` must already be sanitised, `phone` E.164, `email` normalised.
 */
async function openProviderAccountForLead(input) {
    const { leadId, fullName, phone, email, trades } = input;
    const existing = await findAccount(phone, email);
    if (existing)
        return linkLeadTo(existing);
    if ((0, incomplete_signups_1.isInternalOrTestEmail)(email))
        return { outcome: 'not_opened', leadPatch: {} };
    await (0, abuse_rate_limit_1.assertUserRateLimit)({
        subjectId: 'all',
        action: 'providerFormAccount',
        maxAttempts: exports.FORM_ACCOUNTS_PER_DAY,
        windowSeconds: 24 * 60 * 60,
    });
    let uid;
    try {
        const created = await admin.auth().createUser({
            email,
            emailVerified: false,
            phoneNumber: phone,
            ...(fullName ? { displayName: fullName } : {}),
        });
        uid = created.uid;
    }
    catch (error) {
        // Two submissions at once: the other one created it.
        const winner = await findAccount(phone, email);
        if (winner)
            return linkLeadTo(winner);
        throw error;
    }
    try {
        await db()
            .collection('users')
            .doc(uid)
            .set({
            uid,
            email,
            ...(fullName ? { fullName, displayName: fullName } : {}),
            phoneNumber: phone,
            phoneNumberE164: phone,
            phoneVerified: false,
            userType: 'provider',
            roles: ['provider'],
            isProvider: true,
            isCustomer: false,
            providerStatus: 'pending_review',
            ...(trades[0] ? { primaryCategory: trades[0] } : {}),
            signupSource: exports.PROVIDER_FORM_SIGNUP_SOURCE,
            formLeadId: leadId,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
    }
    catch (error) {
        // No account without a profile; the next submission starts clean.
        await admin.auth().deleteUser(uid).catch(() => undefined);
        throw error;
    }
    return {
        outcome: 'created',
        leadPatch: { status: 'registered', registeredUid: uid, registeredAt: new Date() },
    };
}
/**
 * Call when an SMS code has just opened an usta account, before the profile is
 * marked phone-verified. `typedEmail` is what the SMS holder typed ('' from
 * app versions without the field). Returns fields to merge into the profile.
 *
 * - A form account never proven by SMS keeps its e-mail only when the SMS
 *   holder typed that same address (or Google already proved it).
 * - An account with no e-mail gets the typed one, so Google reaches it later.
 * - Any other account's e-mail is left alone.
 */
async function settleEmailOnPhoneProof(input) {
    const { uid, phone, user, typedEmail } = input;
    // A claim can outlive its Auth user; signing in re-creates it, nothing to settle.
    const record = await authUserOrNull(() => admin.auth().getUser(uid));
    if (!record)
        return {};
    const doubtful = !!record.email &&
        isUnprovenFormAccount(user) &&
        record.emailVerified !== true &&
        record.email !== typedEmail;
    if (record.email && !doubtful) {
        return {
            ...(user?.email ? {} : { email: record.email }),
            ...(record.emailVerified === true ? {} : { phoneProvenBeforeEmail: true }),
        };
    }
    if (typedEmail) {
        try {
            await admin.auth().updateUser(uid, { email: typedEmail, emailVerified: false });
            return { email: typedEmail, phoneProvenBeforeEmail: true };
        }
        catch (error) {
            if (errorCode(error) !== 'auth/email-already-exists')
                throw error;
        }
    }
    if (!doubtful)
        return {};
    // Auth cannot clear an e-mail, so the never-used account is re-created under
    // the same uid with the phone only.
    await admin.auth().deleteUser(uid);
    await admin.auth().createUser({
        uid,
        phoneNumber: phone,
        ...(record.displayName ? { displayName: record.displayName } : {}),
    });
    return { email: admin.firestore.FieldValue.delete() };
}
/**
 * The other direction: someone opens an account with another person's e-mail
 * and their own phone. When the address owner later signs in with Google,
 * Firebase hands them that account and drops the phone, but the phone claim
 * would still open it. So a number proven while the e-mail was unproven stops
 * working by SMS once Google proves the e-mail, until it is verified again from
 * inside the account (onPhoneVerifiedInSession).
 */
async function numberPredatesEmailOwner(uid, phone, user) {
    if (user?.phoneProvenBeforeEmail !== true)
        return false;
    const record = await authUserOrNull(() => admin.auth().getUser(uid));
    return (record?.emailVerified === true &&
        record.phoneNumber !== phone &&
        (record.providerData ?? []).some((p) => p.providerId === 'google.com'));
}
/**
 * A signed-in person (not an SMS-only session) just verified `phone`. Returns
 * the profile fields that settle the guard above, and drops the claim of an
 * earlier number so that it can no longer open this account.
 */
async function onPhoneVerifiedInSession(input) {
    const { uid, phone, signInProvider, user } = input;
    if (user?.phoneProvenBeforeEmail !== true || signInProvider === 'custom')
        return {};
    const earlier = String(user.phoneNumber ?? '');
    if (earlier && earlier !== phone)
        await (0, phone_identity_registry_1.releasePhoneIdentityClaim)(uid, earlier);
    return { phoneProvenBeforeEmail: false };
}
/**
 * Someone proved this number by SMS outside the form account that carries it.
 * The unused form account lets the number go; with `markDuplicate` (the person
 * is an usta in the other account) it also leaves the approval queue and the
 * reminder automation. Nothing is deleted.
 */
async function releaseUnprovenFormPhone(phone, winnerUid, markDuplicate) {
    const holder = await authUserOrNull(() => admin.auth().getUserByPhoneNumber(phone));
    if (!holder || holder.uid === winnerUid)
        return false;
    const ref = db().collection('users').doc(holder.uid);
    const user = (await ref.get()).data();
    if (!isUnprovenFormAccount(user))
        return false;
    await admin.auth().updateUser(holder.uid, { phoneNumber: null });
    if (markDuplicate) {
        await ref.set({
            duplicateOfUid: winnerUid,
            duplicateDetectedAt: admin.firestore.FieldValue.serverTimestamp(),
            providerStatus: 'duplicate',
        }, { merge: true });
    }
    return true;
}
