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
exports.providerSignupLink = exports.createProviderSignupLink = exports.MIN_PASSWORD_LENGTH = exports.SIGNUP_LINK_PAGE = exports.SIGNUP_LINK_TTL_MS = exports.SIGNUP_LINK_SOURCE = exports.SIGNUP_LINKS_COLLECTION = void 0;
exports.signupLinkUrl = signupLinkUrl;
exports.leadAccount = leadAccount;
exports.createSignupLinkForLead = createSignupLinkForLead;
exports.createProviderSignupLinkHandler = createProviderSignupLinkHandler;
exports.providerSignupLinkHandler = providerSignupLinkHandler;
/**
 * Personal sign-up link for an usta who left the ad form (owner, 2026-12-10):
 * open link -> "e-mail" or "Google" -> set a password -> signed in on the usta
 * home. Page: web/u.html. The SMS that carries it: provider_signup_sms.ts.
 *
 * The token is 96 random bits (short enough for one SMS), only its SHA-256 is
 * stored, it works for 7 days and is used up when the password is saved, not
 * before. It is sent to the lead's own phone, so holding it counts as proof of
 * that number. Who gets what:
 *  - no account on the number: one is opened (or the caller's new Google user
 *    is completed, same uid);
 *  - the never-used account the application form opened: it gets the password;
 *  - any other account on the number or e-mail: nothing is written, the page
 *    says "sign in". So staff, customer, approved or suspended accounts are
 *    never given an usta role here.
 */
const crypto_1 = require("crypto");
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const incomplete_signups_1 = require("../admin/incomplete_signups");
const staff_permissions_1 = require("../admin/staff_permissions");
const provider_quick_lead_1 = require("../marketplace/provider_quick_lead");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const phone_otp_1 = require("./phone_otp");
const phone_identity_registry_1 = require("./phone_identity_registry");
const phone_verification_core_1 = require("./phone_verification_core");
const provider_form_account_1 = require("./provider_form_account");
const db = () => admin.firestore();
exports.SIGNUP_LINKS_COLLECTION = 'provider_signup_links';
exports.SIGNUP_LINK_SOURCE = 'provider_signup_link';
exports.SIGNUP_LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** The usta web app: the page signs in here and the app finds the session. */
exports.SIGNUP_LINK_PAGE = 'https://cleanza-app-35ca2.web.app/u';
exports.MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const TOKEN_BYTES = 12;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16}$/;
/** A save that died half way may be retried after this. */
const CLAIM_MS = 2 * 60 * 1000;
const INVALID_LINK_MESSAGE = 'Bu link çalışmıyor. Süresi dolmuş olabilir.';
const EMAIL_MESSAGE = 'Geçerli bir e-posta adresi girin.';
const PASSWORD_MESSAGE = `Şifre en az ${exports.MIN_PASSWORD_LENGTH} karakter olmalı.`;
const GOOGLE_AGAIN_MESSAGE = 'Google girişi doğrulanamadı. Lütfen tekrar deneyin.';
const SAVE_FAILED_MESSAGE = 'Hesap açılamadı. Lütfen tekrar deneyin.';
/** Product-ad chip on the form; not a service category. */
const NOT_A_CATEGORY = 'Ürün satışı ve montajı';
/** The token rides in the fragment, so it never reaches a server log or referrer. */
function signupLinkUrl(token) {
    return `${exports.SIGNUP_LINK_PAGE}#${token}`;
}
function linkId(token) {
    return (0, crypto_1.createHash)('sha256').update(token).digest('hex');
}
function callerKey(request) {
    const ip = String(request.rawRequest?.ip ?? 'unknown');
    return (0, crypto_1.createHash)('sha256').update(ip).digest('hex').slice(0, 32);
}
function millis(value) {
    if (value instanceof Date)
        return value.getTime();
    const t = value;
    return t && typeof t.toMillis === 'function' ? t.toMillis() : 0;
}
function errorCode(error) {
    return String(error?.code ?? '');
}
function invalidLink() {
    return new https_1.HttpsError('failed-precondition', INVALID_LINK_MESSAGE, { reasonCode: 'signup_link_invalid' });
}
async function isStaff(uid) {
    return (await db().collection('staff').doc(uid).get()).exists;
}
/**
 * What already exists for this lead's number. `ownUid` is an account the caller
 * is entitled to finish: the one they just signed in to with Google, or the one
 * an earlier, interrupted save of this same link was writing.
 */
async function leadAccount(lead, phone, ownUids = []) {
    const registered = String(lead.registeredUid ?? '');
    const byPhone = (await (0, provider_form_account_1.findAccount)(phone)) ?? '';
    const uid = byPhone || registered;
    if (!uid)
        return { kind: 'none' };
    if (registered && byPhone && registered !== byPhone)
        return { kind: 'taken' };
    if (await isStaff(uid))
        return { kind: 'taken' };
    const user = (await db().collection('users').doc(uid).get()).data();
    const record = await (0, provider_form_account_1.authUserOrNull)(() => admin.auth().getUser(uid));
    if (!user || !record || record.disabled)
        return { kind: 'taken' };
    if (user.signupSource !== provider_form_account_1.PROVIDER_FORM_SIGNUP_SOURCE || user.providerStatus !== 'pending_review') {
        return { kind: 'taken' };
    }
    if (user.phoneNumber !== phone)
        return { kind: 'taken' };
    if (ownUids.includes(uid))
        return { kind: 'form_account', uid };
    const used = user.phoneVerified === true ||
        !!record.metadata?.lastSignInTime ||
        (record.providerData ?? []).some((p) => p.providerId === 'password' || p.providerId === 'google.com');
    return used ? { kind: 'taken' } : { kind: 'form_account', uid };
}
/** Issues a link for a lead whose number has no account anyone can sign in to. */
async function createSignupLinkForLead(leadId, createdBy, nowMs = Date.now()) {
    const snap = await db().collection(provider_quick_lead_1.PROVIDER_QUICK_LEADS_COLLECTION).doc(leadId).get();
    const lead = snap.data();
    if (!lead)
        return { created: false, reason: 'no_lead' };
    const phone = (0, phone_verification_core_1.normalizePhoneE164)(lead.phone);
    if (!phone)
        return { created: false, reason: 'no_phone' };
    if ((await leadAccount(lead, phone)).kind === 'taken')
        return { created: false, reason: 'has_account' };
    const token = (0, crypto_1.randomBytes)(TOKEN_BYTES).toString('base64url');
    const expiresAtMs = nowMs + exports.SIGNUP_LINK_TTL_MS;
    await db()
        .collection(exports.SIGNUP_LINKS_COLLECTION)
        .doc(linkId(token))
        .set({
        leadId,
        phone,
        createdBy,
        createdAt: new Date(nowMs),
        expiresAt: new Date(expiresAtMs),
    });
    return { created: true, url: signupLinkUrl(token), expiresAtMs };
}
async function createProviderSignupLinkHandler(request) {
    if (!request.auth?.uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    (0, staff_permissions_1.assertStaffPermission)(await (0, staff_permissions_1.loadStaffContext)(request), 'providers.approve');
    const leadId = String(request.data?.leadId ?? '').trim();
    if (!leadId || leadId.includes('/'))
        throw new https_1.HttpsError('invalid-argument', 'Başvuru seçilmedi.');
    return { ok: true, ...(await createSignupLinkForLead(leadId, request.auth.uid)) };
}
/** Takes the link for one save; two taps cannot open two accounts. */
async function claimLink(ref, nowMs) {
    await db().runTransaction(async (tx) => {
        const data = (await tx.get(ref)).data();
        if (!data || data.usedAt || nowMs - millis(data.claimedAt) < CLAIM_MS)
            throw invalidLink();
        tx.set(ref, { claimedAt: new Date(nowMs) }, { merge: true });
    });
}
/** The caller's own Google session (the page sends its ID token), if any. */
function googleCaller(request) {
    const uid = request.auth?.uid;
    const token = request.auth?.token;
    if (!uid || token?.firebase?.sign_in_provider !== 'google.com' || token.email_verified !== true)
        return null;
    const email = (0, provider_form_account_1.normalizeEmail)(token.email);
    return email ? { uid, email } : null;
}
/** A Google user may take the link if it is brand new or is the lead's own form account. */
async function googleUserFits(uid, account) {
    if (account.kind === 'form_account' && account.uid === uid)
        return true;
    if (await isStaff(uid))
        return false;
    return !(await db().collection('users').doc(uid).get()).exists;
}
/**
 * Public.
 *  - `action: 'open'`: can this link be used?
 *  - `action: 'google'`: (signed in with Google) can that Google user take it?
 *  - `action: 'register'`: save the password and finish the account; with
 *    `method: 'google'` on the Google user, otherwise with the typed `email`.
 * The page then signs in with that e-mail and password.
 */
async function providerSignupLinkHandler(request) {
    await (0, abuse_rate_limit_1.assertUserRateLimit)({
        subjectId: callerKey(request),
        action: 'providerSignupLink',
        maxAttempts: 40,
        windowSeconds: 60 * 60,
    });
    const token = String(request.data?.token ?? '').trim();
    if (!TOKEN_PATTERN.test(token))
        throw invalidLink();
    const ref = db().collection(exports.SIGNUP_LINKS_COLLECTION).doc(linkId(token));
    const link = (await ref.get()).data();
    if (!link)
        throw invalidLink();
    if (link.usedAt)
        return { ok: true, status: 'used' };
    const nowMs = Date.now();
    if (millis(link.expiresAt) <= nowMs)
        throw invalidLink();
    const phone = String(link.phone ?? '');
    const leadId = String(link.leadId ?? '');
    const leadRef = db().collection(provider_quick_lead_1.PROVIDER_QUICK_LEADS_COLLECTION).doc(leadId);
    const lead = (await leadRef.get()).data();
    if (!lead)
        throw invalidLink();
    const action = String(request.data?.action ?? 'open');
    const google = googleCaller(request);
    const resumeUid = String(link.pendingUid ?? '');
    const account = await leadAccount(lead, phone, [google?.uid ?? '', resumeUid].filter(Boolean));
    if (account.kind === 'taken')
        return { ok: true, status: 'phone_has_account' };
    const fullName = (0, phone_otp_1.sanitizeDisplayName)(lead.fullName);
    if (action === 'google') {
        if (!google)
            throw new https_1.HttpsError('unauthenticated', GOOGLE_AGAIN_MESSAGE);
        return (await googleUserFits(google.uid, account))
            ? { ok: true, status: 'ready', email: google.email }
            : { ok: true, status: 'email_has_account' };
    }
    if (action !== 'register') {
        return { ok: true, status: 'ready', firstName: fullName.split(' ')[0] ?? '', phoneLast4: phone.slice(-4) };
    }
    await (0, abuse_rate_limit_1.assertUserRateLimit)({
        subjectId: ref.id,
        action: 'providerSignupLinkSave',
        maxAttempts: 10,
        windowSeconds: 24 * 60 * 60,
    });
    const password = typeof request.data?.password === 'string' ? request.data.password : '';
    if (password.length < exports.MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
        throw new https_1.HttpsError('invalid-argument', PASSWORD_MESSAGE);
    }
    const withGoogle = request.data?.method === 'google';
    let email;
    if (withGoogle) {
        if (!google)
            throw new https_1.HttpsError('unauthenticated', GOOGLE_AGAIN_MESSAGE);
        if (!(await googleUserFits(google.uid, account)))
            return { ok: true, status: 'email_has_account' };
        email = google.email;
    }
    else {
        email = (0, provider_form_account_1.normalizeEmail)(request.data?.email);
        if (!email || (0, incomplete_signups_1.isInternalOrTestEmail)(email))
            throw new https_1.HttpsError('invalid-argument', EMAIL_MESSAGE);
        const owner = await (0, provider_form_account_1.authUserOrNull)(() => admin.auth().getUserByEmail(email));
        const ownForm = account.kind === 'form_account' && owner?.uid === account.uid;
        if (owner && !ownForm)
            return { ok: true, status: 'email_has_account' };
    }
    await claimLink(ref, nowMs);
    const release = () => ref.set({ claimedAt: admin.firestore.FieldValue.delete() }, { merge: true });
    // Which Auth user gets the password: the Google one, the form's, or a new one.
    const existingUid = withGoogle ? google.uid : account.kind === 'form_account' ? account.uid : '';
    const hasFormProfile = account.kind === 'form_account' && account.uid === existingUid;
    let uid = existingUid;
    try {
        if (existingUid) {
            // Remembered first, so that a save that dies half way can be repeated.
            await ref.set({ pendingUid: existingUid }, { merge: true });
            // The form opened another account for this number with an address the
            // person did not pick: it lets the number go (never used, kept for staff).
            if (account.kind === 'form_account' && account.uid !== existingUid) {
                await (0, provider_form_account_1.releaseUnprovenFormPhone)(phone, existingUid, true);
            }
            await admin.auth().updateUser(existingUid, {
                password,
                phoneNumber: phone,
                ...(withGoogle ? {} : { email, emailVerified: false }),
            });
        }
        else {
            uid = (await admin.auth().createUser({
                email,
                emailVerified: false,
                password,
                phoneNumber: phone,
                ...(fullName ? { displayName: fullName } : {}),
            })).uid;
        }
    }
    catch (error) {
        await release();
        if (errorCode(error) === 'auth/email-already-exists')
            return { ok: true, status: 'email_has_account' };
        if (errorCode(error) === 'auth/phone-number-already-exists')
            return { ok: true, status: 'phone_has_account' };
        // Never log the request: it carries the password.
        console.error('provider signup link: account save failed', { code: errorCode(error) });
        throw new https_1.HttpsError('internal', SAVE_FAILED_MESSAGE);
    }
    const trades = (Array.isArray(lead.trades) ? lead.trades : []).filter((t) => typeof t === 'string' && !!t.trim() && t !== NOT_A_CATEGORY);
    const profile = {
        uid,
        email,
        ...(fullName && !hasFormProfile ? { fullName, displayName: fullName } : {}),
        phoneNumber: phone,
        phoneNumberE164: phone,
        phoneVerified: true,
        phoneVerificationRequired: false,
        phoneVerifiedAt: admin.firestore.FieldValue.serverTimestamp(),
        phoneVerifiedVia: exports.SIGNUP_LINK_SOURCE,
        // A typed e-mail is not proven (see numberPredatesEmailOwner); Google's is.
        phoneProvenBeforeEmail: !withGoogle,
        userType: 'provider',
        roles: ['provider'],
        isProvider: true,
        isCustomer: false,
        providerStatus: 'pending_review',
        providerTier: 'applicant',
        isProviderApproved: false,
        canBid: false,
        documentsRequired: true,
        // With a category the app opens the usta home (documents, service areas)
        // instead of asking the application questions again.
        ...(trades.length ? { primaryCategory: trades[0], serviceCategories: trades } : {}),
        ...(hasFormProfile ? {} : { signupSource: exports.SIGNUP_LINK_SOURCE, createdAt: admin.firestore.FieldValue.serverTimestamp() }),
        passwordSetVia: exports.SIGNUP_LINK_SOURCE,
        formLeadId: leadId,
        ...(lead.isTestData === true ? { isTestData: true, testRunId: String(lead.testRunId ?? '') } : {}),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    try {
        await (0, phone_identity_registry_1.claimVerifiedPhoneIdentity)({ uid, phoneE164: phone, roles: ['provider'] });
        await db().collection('users').doc(uid).set(profile, { merge: true });
    }
    catch (error) {
        // No half account: the usta can press save again.
        await (0, phone_identity_registry_1.releasePhoneIdentityClaim)(uid, phone).catch(() => undefined);
        if (!existingUid)
            await admin.auth().deleteUser(uid).catch(() => undefined);
        await release();
        console.error('provider signup link: profile write failed', { code: errorCode(error) });
        throw new https_1.HttpsError('internal', SAVE_FAILED_MESSAGE);
    }
    // The account stands; the bookkeeping below must not turn success into an error.
    await Promise.all([
        ref.set({ usedAt: new Date(), usedByUid: uid }, { merge: true }),
        leadRef.set({ email, status: 'registered', registeredUid: uid, registeredAt: new Date() }, { merge: true }),
        (0, phone_otp_1.matchAndBackfillProviderFromLead)(uid, phone, profile),
    ]).catch((error) => console.error('provider signup link: lead link failed', { code: errorCode(error) }));
    return { ok: true, status: 'created', email };
}
exports.createProviderSignupLink = (0, https_1.onCall)({ enforceAppCheck: true }, createProviderSignupLinkHandler);
// Public like the application form: the page has no App Check; the token is the key.
exports.providerSignupLink = (0, https_1.onCall)(providerSignupLinkHandler);
