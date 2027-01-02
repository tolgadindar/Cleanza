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
exports.verifyPhoneOtp = exports.sendPhoneOtp = exports.CUSTOMER_LOGIN_PURPOSE = exports.CUSTOMER_REQUEST_PURPOSE = exports.PRODUCT_ORDER_PURPOSE = exports.PHONE_OTP_VERIFIED_TTL_MS = exports.PHONE_OTP_VERIFIED_COLLECTION = void 0;
exports.sendPhoneOtpHandler = sendPhoneOtpHandler;
exports.evaluateProviderPhoneAccount = evaluateProviderPhoneAccount;
exports.isPrivilegedAccount = isPrivilegedAccount;
exports.evaluateGuestCustomerPhoneAccount = evaluateGuestCustomerPhoneAccount;
exports.evaluateProductOrderPhoneAccount = evaluateProductOrderPhoneAccount;
exports.evaluatePhoneAccountSwitch = evaluatePhoneAccountSwitch;
exports.sanitizeDisplayName = sanitizeDisplayName;
exports.matchAndBackfillProviderFromLead = matchAndBackfillProviderFromLead;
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
const callable_regions_1 = require("../config/callable_regions");
const phone_verification_core_1 = require("./phone_verification_core");
const sms_provider_1 = require("../notifications/sms_provider");
const notification_secrets_1 = require("../notifications/notification_secrets");
const phone_identity_registry_1 = require("./phone_identity_registry");
const incomplete_signups_1 = require("../admin/incomplete_signups");
const person_name_1 = require("./person_name");
const staff_permissions_1 = require("../admin/staff_permissions");
const provider_match_helpers_1 = require("../marketplace/provider_match_helpers");
const provider_form_account_1 = require("./provider_form_account");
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
/**
 * Runs one guest-session step. On failure the real error and the step name go
 * to the Cloud Logging entry only; the client gets a generic message (the raw
 * IAM/Admin SDK text must not be exposed). The step name is what made the
 * 2026-10-03 incident (missing Service Account Token Creator on the runtime
 * service account) diagnosable.
 */
async function guestStep(step, run) {
    try {
        return await run();
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error('verifyPhoneOtp guest step failed', { step, message });
        throw new https_1.HttpsError('internal', 'Misafir oturumu oluşturulamadı. Lütfen tekrar deneyin.');
    }
}
/**
 * Whether the account already tied to a verified phone may be signed in by the
 * usta quick sign-up. This OTP-only path is for ONBOARDING: it qualifies a
 * phone with no user document yet (new / orphaned identity) or an existing
 * provider account that is still being onboarded (not approved). It never
 * signs in:
 *  - staff accounts or customer accounts (no entering/converting other roles),
 *  - an APPROVED usta (payout/IBAN data, active jobs - those log in with
 *    e-mail + password; a SIM swap must not be enough),
 *  - a suspended/rejected usta (needs support).
 */
function evaluateProviderPhoneAccount(userData, isStaff) {
    if (isStaff)
        return { allowed: false, isNew: false, reason: 'staff' };
    if (!userData)
        return { allowed: true, isNew: true };
    const roles = Array.isArray(userData.roles) ? userData.roles : [];
    const isProviderAccount = userData.userType === 'provider' || userData.isProvider === true || roles.includes('provider');
    if (!isProviderAccount)
        return { allowed: false, isNew: false, reason: 'not_provider' };
    const status = providerStatusOf(userData);
    // A closed account was an usta's (finance records, job history): not by SMS.
    if (status === 'suspended' || status === 'rejected' || status === 'closed') {
        return { allowed: false, isNew: false, reason: 'blocked' };
    }
    // The same reading of "approved" as the marketplace (provider_match_helpers).
    const approved = (0, provider_match_helpers_1.isApprovedProviderDoc)(userData) ||
        userData.providerTier === 'approved';
    if (approved)
        return { allowed: false, isNew: false, reason: 'approved' };
    return { allowed: true, isNew: false };
}
function providerStatusOf(userData) {
    return String(userData?.providerStatus ?? userData?.status ?? '').trim().toLowerCase();
}
/**
 * Every way an account holds staff or admin power: its own staff or admins
 * document, the protected owner uid, and through its sign-in e-mail the admin
 * whitelist and a staff record kept under another id (panel_admin_auth.ts,
 * firestore.rules isActiveAdmin and the staff rules keyed by e-mail). One SMS
 * code must open none of them.
 */
async function isPrivilegedAccount(uid) {
    if (!uid)
        return false;
    if (uid === staff_permissions_1.PROTECTED_SUPER_ADMIN_UID)
        return true;
    const [staffSnap, adminSnap, record] = await Promise.all([
        db().collection('staff').doc(uid).get(),
        db().collection('admins').doc(uid).get(),
        (0, provider_form_account_1.authUserOrNull)(() => admin.auth().getUser(uid)),
    ]);
    if (staffSnap.exists || adminSnap.exists)
        return true;
    const email = String(record?.email ?? '').trim().toLowerCase();
    if (!email)
        return false;
    const [whitelisted, byEmail, byCorporateEmail] = await Promise.all([
        db().collection('admin_whitelist').doc(email).get(),
        db().collection('staff').where('email', '==', email).limit(1).get(),
        db().collection('staff').where('corporateEmail', '==', email).limit(1).get(),
    ]);
    return whitelisted.exists || !byEmail.empty || !byCorporateEmail.empty;
}
/**
 * The account that has proven this phone, or '' when nobody has. A claim that
 * names an account which never proved the number (see isPhoneClaimProven) is
 * released here: whoever just entered the SMS code is the number's holder, and
 * must not be let into, or locked out by, an account that only typed it.
 * `self` is the caller, whose own claim is left as it is.
 */
async function provenClaimOwner(phone, self = '') {
    const claimSnap = await db().collection('phone_identity_claims').doc((0, phone_identity_registry_1.phoneIdentityKey)(phone)).get();
    const claim = claimSnap.data();
    const owner = String(claim?.uid ?? '').trim();
    if (!owner || owner === self || claim?.proven === true)
        return owner;
    const [record, userSnap] = await Promise.all([
        (0, provider_form_account_1.authUserOrNull)(() => admin.auth().getUser(owner)),
        db().collection('users').doc(owner).get(),
    ]);
    const user = userSnap.exists ? userSnap.data() : undefined;
    if ((0, phone_identity_registry_1.isPhoneClaimProven)({ claim, phone, authPhone: record?.phoneNumber ?? '', user }))
        return owner;
    await (0, phone_identity_registry_1.releasePhoneIdentityClaim)(owner, phone);
    console.info('phone claim released: the account never proved the number', { uid: owner });
    return '';
}
const PROVIDER_PHONE_CONFLICT_MESSAGES = {
    staff: 'Bu telefon numarası usta olmayan bir hesaba bağlı. Usta kaydı için farklı bir numara kullanın veya destekle iletişime geçin.',
    not_provider: 'Bu telefon numarası usta olmayan bir hesaba bağlı. Usta kaydı için farklı bir numara kullanın veya destekle iletişime geçin.',
    approved: 'Bu numara onaylı bir usta hesabına bağlı. Lütfen e-posta ve şifrenizle giriş yapın.',
    blocked: 'Bu hesap şu anda kullanılamıyor. Lütfen destekle iletişime geçin.',
};
/**
 * Whether the account already tied to a verified phone may be signed in by the
 * CUSTOMER guest quick-start (OTP only). Added 2026-10-03: the guest branch used
 * to mint a session for ANY uid that had claimed the phone - including a usta
 * (payout/IBAN data) or a staff account - so SMS access alone opened them. Now
 * it only reuses a phone with no user document yet or a customer account;
 * usta/staff accounts must log in with e-mail + password.
 */
function evaluateGuestCustomerPhoneAccount(userData, isStaff) {
    if (isStaff)
        return { allowed: false };
    if (!userData)
        return { allowed: true };
    const roles = Array.isArray(userData.roles) ? userData.roles : [];
    const isProviderAccount = userData.userType === 'provider' || userData.isProvider === true || roles.includes('provider');
    return { allowed: !isProviderAccount };
}
/** What the product page (/go/urun) sends with the code, so usta and staff can buy there too. */
exports.PRODUCT_ORDER_PURPOSE = 'product_order';
/** The job form (job_intake_wizard_screen.dart): usta and staff can ask for a service too. */
exports.CUSTOMER_REQUEST_PURPOSE = 'customer_request';
/** Customer sign-in by phone (login_screen.dart): reaches a separate customer account that exists, never opens one. */
exports.CUSTOMER_LOGIN_PURPOSE = 'customer_login';
/**
 * Whose session one SMS code opens for an order on the product page or a job
 * request (CUSTOMER_REQUEST_PURPOSE). `purpose`
 * comes from the client, so it must never open more than SMS alone already
 * does:
 *  - a new phone or a customer: the guest flow, unchanged;
 *  - staff and every usta (onboarding, approved, closed): never that account,
 *    but a separate customer account that holds nothing of it
 *    (provisionSeparateBuyerSession). The phone's tie to the account may be
 *    unproven (claimVerifiedPhone takes no SMS proof), so the code's holder is
 *    never let into it;
 *  - a suspended or rejected usta: nothing.
 */
function evaluateProductOrderPhoneAccount(userData, isStaff) {
    if (isStaff)
        return { open: 'separate_buyer', ownerKind: 'staff' };
    if (evaluateGuestCustomerPhoneAccount(userData, false).allowed)
        return { open: 'guest' };
    const status = providerStatusOf(userData);
    if (status === 'suspended' || status === 'rejected')
        return { open: 'none' };
    return { open: 'separate_buyer', ownerKind: 'provider' };
}
const PRODUCT_ORDER_REFUSED_MESSAGE = 'Bu hesap şu anda kullanılamıyor. Lütfen destekle iletişime geçin.';
const FRESH_ACCOUNT_MS = 24 * 60 * 60 * 1000;
/**
 * A person who signed up by phone and later taps "Google ile giriş" gets a
 * second account. When that brand-new Google session then proves the same
 * phone by SMS, it is moved to the existing account instead.
 *
 * Only for a Google account under a day old with no verified phone of its own,
 * and only into an account whose Firebase Auth record itself holds the phone
 * (a registry claim alone is not enough: claimVerifiedPhone takes no SMS
 * proof). The target must be one SMS alone may already open — the same rules
 * as the usta quick sign-up and the guest flow: never staff, never an
 * approved or blocked usta.
 */
function evaluatePhoneAccountSwitch(f) {
    if (f.callerSignInProvider !== 'google.com')
        return false;
    if (!f.callerCreatedAtMs || f.nowMs - f.callerCreatedAtMs > FRESH_ACCOUNT_MS)
        return false;
    if (f.callerData?.phoneVerified === true)
        return false;
    if (f.ownerAuthDisabled || f.ownerAuthPhone !== f.phone)
        return false;
    if (!f.ownerData || f.ownerIsStaff)
        return false;
    return (0, provider_form_account_1.isProviderProfile)(f.callerData)
        ? evaluateProviderPhoneAccount(f.ownerData, false).allowed
        : evaluateGuestCustomerPhoneAccount(f.ownerData, false).allowed;
}
/** Returns the existing account's session, or null to carry on as before. */
async function switchToExistingPhoneAccount(request, uid, phone) {
    if (request.data?.allowAccountSwitch !== true)
        return null;
    const claim = await db().collection('phone_identity_claims').doc((0, phone_identity_registry_1.phoneIdentityKey)(phone)).get();
    const ownerUid = String(claim.data()?.uid ?? '').trim();
    if (!ownerUid || ownerUid === uid)
        return null;
    const [callerAuth, ownerAuth, callerSnap, ownerSnap, ownerIsStaff] = await Promise.all([
        admin.auth().getUser(uid),
        admin.auth().getUser(ownerUid).catch(() => null),
        db().collection('users').doc(uid).get(),
        db().collection('users').doc(ownerUid).get(),
        isPrivilegedAccount(ownerUid),
    ]);
    if (!ownerAuth)
        return null;
    const token = request.auth?.token;
    const allowed = evaluatePhoneAccountSwitch({
        phone,
        nowMs: Date.now(),
        callerSignInProvider: String(token?.firebase?.sign_in_provider ?? ''),
        callerCreatedAtMs: Date.parse(callerAuth.metadata.creationTime ?? '') || 0,
        callerData: callerSnap.exists ? callerSnap.data() : undefined,
        ownerAuthPhone: ownerAuth.phoneNumber ?? '',
        ownerAuthDisabled: ownerAuth.disabled === true,
        ownerData: ownerSnap.exists ? ownerSnap.data() : undefined,
        ownerIsStaff,
    });
    if (!allowed)
        return null;
    const customToken = await admin.auth().createCustomToken(ownerUid);
    // Nothing is merged or deleted; the new account is only marked for staff.
    if (callerSnap.exists) {
        await callerSnap.ref.set({ duplicateOfUid: ownerUid, duplicateDetectedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
    }
    return { ok: true, phone, customToken, switchedToExistingAccount: true };
}
/**
 * A staff member or an approved usta buying on the product page. Their own
 * account is not signed in or written: the session is for a separate customer
 * account with no phone on its sign-in record (the owner's account keeps it,
 * and the phone claim too), no e-mail, no claims, no staff document and no usta
 * profile. The same account comes back for the same phone and owner. Refused
 * when the owner's account is disabled, or when the buyer account was ever
 * given more than a customer has.
 */
async function provisionSeparateBuyerSession(phone, ownerUid, ownerKind) {
    const refuse = () => new https_1.HttpsError('failed-precondition', PRODUCT_ORDER_REFUSED_MESSAGE, {
        reasonCode: 'guest_phone_non_customer_account',
        accountKind: ownerKind,
    });
    const owner = await guestStep('BUYER_OWNER_CHECK', () => (0, provider_form_account_1.authUserOrNull)(() => admin.auth().getUser(ownerUid)));
    if (owner?.disabled === true)
        throw refuse();
    const uid = (0, phone_identity_registry_1.separateBuyerUid)(phone, ownerUid);
    const record = await guestStep('BUYER_AUTH_USER', async () => {
        try {
            await admin.auth().createUser({ uid });
        }
        catch (error) {
            if (error.code !== 'auth/uid-already-exists')
                throw error;
        }
        return admin.auth().getUser(uid);
    });
    const [userSnap, privileged] = await guestStep('BUYER_ACCOUNT_CHECK', () => Promise.all([db().collection('users').doc(uid).get(), isPrivilegedAccount(uid)]));
    const plainCustomer = uid !== ownerUid &&
        record.disabled !== true &&
        Object.keys(record.customClaims ?? {}).length === 0 &&
        !record.email &&
        !privileged &&
        !(0, provider_form_account_1.isProviderProfile)(userSnap.exists ? userSnap.data() : undefined);
    if (!plainCustomer)
        throw refuse();
    await guestStep('BUYER_REGISTRY', () => db()
        .collection(phone_identity_registry_1.SEPARATE_BUYER_ACCOUNTS_COLLECTION)
        .doc(uid)
        .set({
        uid,
        ownerUid,
        ownerKind,
        phoneKey: (0, phone_identity_registry_1.phoneIdentityKey)(phone),
        phoneLast4: phone.slice(-4),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true }));
    await guestStep('BUYER_WRITE_USER', () => db()
        .collection('users')
        .doc(uid)
        .set({
        uid,
        userType: 'customer',
        isCustomer: true,
        phoneNumber: phone,
        phoneNumberE164: phone,
        phoneVerified: true,
        phoneVerificationRequired: false,
        phoneVerifiedAt: admin.firestore.FieldValue.serverTimestamp(),
        profileCompleted: false,
        guestCreated: true,
        linkedOwnerUid: ownerUid,
        linkedOwnerKind: ownerKind,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true }));
    const customToken = await guestStep('BUYER_CREATE_CUSTOM_TOKEN', () => admin.auth().createCustomToken(uid));
    return { ok: true, phone, customToken };
}
function sanitizeDisplayName(raw) {
    return (0, person_name_1.tidyName)((0, person_name_1.plainLetters)(String(raw ?? ''))
        .replace(/[^\p{L}\p{N} .'\-]/gu, '')
        .trim()
        .slice(0, 80));
}
const USE_GOOGLE_MESSAGE = 'Güvenliğiniz için bu sefer "Google ile devam et" ile girin, ardından telefonunuzu bir kez daha doğrulayın.';
const EMAIL_TAKEN_MESSAGE = 'Bu e-posta adresiyle zaten bir hesap var. Giriş ekranında "Google ile devam et"i kullanın.';
/**
 * Auth user for a phone with no claim yet. Returns the phone's existing uid if
 * it has one, or null when the typed e-mail belongs to a different account
 * (no second account is opened).
 */
async function createProviderAuthUser(phone, displayName, email) {
    try {
        const created = await admin.auth().createUser({
            phoneNumber: phone,
            ...(displayName ? { displayName } : {}),
            ...(email ? { email } : {}),
        });
        return created.uid;
    }
    catch (error) {
        const code = error.code;
        if (code !== 'auth/phone-number-already-exists' && code !== 'auth/email-already-exists')
            throw error;
        const holder = await (0, provider_form_account_1.authUserOrNull)(() => admin.auth().getUserByPhoneNumber(phone));
        return holder?.uid ?? null;
    }
}
/**
 * Usta quick sign-up (2026-10-03): phone + SMS code, no password. One OTP
 * proves possession and creates (or returns) the usta account and a Firebase
 * session for it. Grants NO privilege: it writes exactly what the client
 * e-mail sign-up writes (userType/roles/isProvider + verified phone). Approval
 * (`providerStatus`, `isProviderApproved`, document approval) stays with staff;
 * the provider interview, documents and approval flow run unchanged afterwards.
 * Since 2026-12-10 the app also sends an e-mail (unverified) so that Google
 * sign-in later reaches this same account.
 */
async function provisionProviderSession(phone, rawDisplayName, rawEmail) {
    let uid = await guestStep('PROVIDER_CLAIM_LOOKUP', () => provenClaimOwner(phone));
    const displayName = sanitizeDisplayName(rawDisplayName);
    const typed = (0, provider_form_account_1.normalizeEmail)(rawEmail);
    const email = typed && !(0, incomplete_signups_1.isInternalOrTestEmail)(typed) ? typed : '';
    if (!uid) {
        const found = await guestStep('PROVIDER_CREATE_USER', () => createProviderAuthUser(phone, displayName, email));
        if (!found) {
            throw new https_1.HttpsError('failed-precondition', EMAIL_TAKEN_MESSAGE, {
                reasonCode: 'provider_signup_email_taken',
            });
        }
        uid = found;
    }
    const [userSnap, privileged] = await guestStep('PROVIDER_ACCOUNT_CHECK', () => Promise.all([db().collection('users').doc(uid).get(), isPrivilegedAccount(uid)]));
    const decision = evaluateProviderPhoneAccount(userSnap.exists ? userSnap.data() : undefined, privileged);
    if (!decision.allowed) {
        throw new https_1.HttpsError('failed-precondition', PROVIDER_PHONE_CONFLICT_MESSAGES[decision.reason ?? 'not_provider'], { reasonCode: 'provider_signup_phone_conflict', reason: decision.reason ?? 'not_provider' });
    }
    const existingUser = userSnap.exists ? userSnap.data() : undefined;
    if (await guestStep('PROVIDER_EMAIL_OWNER', () => (0, provider_form_account_1.numberPredatesEmailOwner)(uid, phone, existingUser))) {
        // The next Google sign-in asks for the phone again.
        await guestStep('PROVIDER_REVERIFY_MARK', () => db()
            .collection('users')
            .doc(uid)
            .set({ phoneVerified: false, phoneVerificationRequired: true }, { merge: true }));
        throw new https_1.HttpsError('failed-precondition', USE_GOOGLE_MESSAGE, {
            reasonCode: 'provider_signup_use_google',
        });
    }
    // Before the claim and the verified mark: a form account may carry an e-mail
    // this SMS holder never typed, and a failure here must not issue a session.
    const emailFields = email || existingUser?.signupSource === provider_form_account_1.PROVIDER_FORM_SIGNUP_SOURCE
        ? await guestStep('PROVIDER_EMAIL', () => (0, provider_form_account_1.settleEmailOnPhoneProof)({ uid, phone, user: existingUser, typedEmail: email }))
        : {};
    await guestStep('PROVIDER_CLAIM_IDENTITY', () => (0, phone_identity_registry_1.claimVerifiedPhoneIdentity)({ uid, phoneE164: phone, roles: ['provider'], proven: true }));
    await guestStep('PROVIDER_WRITE_USER', () => db()
        .collection('users')
        .doc(uid)
        .set({
        uid,
        phoneNumber: phone,
        phoneNumberE164: phone,
        phoneVerified: true,
        phoneVerificationRequired: false,
        phoneVerifiedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        ...emailFields,
        ...(decision.isNew
            ? {
                userType: 'provider',
                roles: ['provider'],
                isProvider: true,
                isCustomer: false,
                // Without this, a quick-signup usta who never continues to
                // provider_interview_screen.dart (which is the only other
                // place that sets this) has providerStatus left unset —
                // invisible to CRM's "Bekleyen başvurular" queue forever,
                // since that query requires providerStatus=='pending_review'
                // (found 2026-10-11: real signups going unseen by staff).
                providerStatus: 'pending_review',
                ...(displayName ? { displayName } : {}),
                signupSource: 'provider_quick_signup',
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            }
            : {}),
    }, { merge: true }));
    // Best effort: mark the CRM lead registered and backfill the name/trade it
    // already gave onto the account. Never blocks the sign-up.
    await matchAndBackfillProviderFromLead(uid, phone, userSnap.data()).catch((error) => console.error('provider quick signup: lead link failed', {
        message: error instanceof Error ? error.message : String(error),
    }));
    const customToken = await guestStep('PROVIDER_CREATE_CUSTOM_TOKEN', () => admin.auth().createCustomToken(uid));
    return { ok: true, phone, customToken, isNewProvider: decision.isNew };
}
/**
 * Root cause (found live 2026-10-16, CRM showing "İsimsiz başvuru" for every
 * usta application): quick-signup is phone+SMS only — it never collects a
 * name — while the ad lead (provider_quick_leads) DID collect name/trades,
 * but nothing ever copied that back onto the new users doc once the lead
 * signed up by phone. No staff left to notice the gap and patch it by hand,
 * so it never closed. Called both at signup time (above) and from the CRM
 * backlog sweep (crm_backlog_sweep.ts) for providers who signed up before
 * this fix existed. Marks matching leads "registered" either way; only
 * writes name/category onto the user doc when it doesn't already have one.
 */
async function matchAndBackfillProviderFromLead(uid, phone, existingUser) {
    const leads = await db().collection('provider_quick_leads').where('phone', '==', phone).limit(5).get();
    if (leads.empty)
        return;
    const leadWithName = leads.docs.find((doc) => sanitizeDisplayName(doc.data().fullName));
    const existingName = sanitizeDisplayName(existingUser?.fullName) || sanitizeDisplayName(existingUser?.displayName);
    const existingCategory = String(existingUser?.primaryCategory ?? '').trim();
    const userBackfill = {};
    if (leadWithName && !existingName) {
        const leadName = sanitizeDisplayName(leadWithName.data().fullName);
        userBackfill.fullName = leadName;
        userBackfill.displayName = leadName;
    }
    if (leadWithName && !existingCategory) {
        const trades = leadWithName.data().trades ?? [];
        const firstTrade = typeof trades[0] === 'string' ? trades[0].trim() : '';
        if (firstTrade)
            userBackfill.primaryCategory = firstTrade;
    }
    await Promise.all([
        ...leads.docs.map((doc) => doc.ref.set({
            status: 'registered',
            registeredUid: uid,
            registeredAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true })),
        ...(Object.keys(userBackfill).length > 0
            ? [db().collection('users').doc(uid).set(userBackfill, { merge: true })]
            : []),
    ]);
}
async function verifyPhoneOtpHandler(request) {
    const phone = (0, phone_verification_core_1.normalizePhoneE164)(request.data?.phone);
    const code = String(request.data?.code ?? '').trim();
    if (!phone || !code)
        throw new https_1.HttpsError('invalid-argument', 'Telefon ve kod zorunludur.');
    const ref = db().collection(CHALLENGE_COLLECTION).doc(phone);
    // In one transaction, so guesses sent side by side are each counted: read
    // apart from the write, they all saw zero attempts.
    const verdict = await db().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists)
            return 'missing';
        const data = snap.data() ?? {};
        const attempts = Number(data.attempts ?? 0);
        if (attempts >= MAX_ATTEMPTS)
            return 'locked';
        const expiresAtMs = data.expiresAt?.toMillis() ?? 0;
        if (Date.now() > expiresAtMs)
            return 'expired';
        if (data.codeHash !== hashCode(phone, code)) {
            tx.update(ref, { attempts: admin.firestore.FieldValue.increment(1) });
            return 'wrong';
        }
        return 'ok';
    });
    if (verdict === 'missing')
        throw new https_1.HttpsError('failed-precondition', 'Önce doğrulama kodu isteyin.');
    if (verdict === 'locked')
        throw new https_1.HttpsError('resource-exhausted', 'Deneme limiti aşıldı. Yeni kod isteyin.');
    if (verdict === 'expired')
        throw new https_1.HttpsError('failed-precondition', 'Kodun süresi doldu. Yeni kod isteyin.');
    if (verdict === 'wrong')
        throw new https_1.HttpsError('invalid-argument', 'Kod hatalı.');
    const now = Date.now();
    const uid = String(request.auth?.uid ?? '').trim();
    if (uid) {
        // A separate buyer account keeps the one phone it was opened for: a second
        // number would be a second way into it.
        if ((0, phone_identity_registry_1.isSeparateBuyerUid)(uid)) {
            throw new https_1.HttpsError('failed-precondition', 'Bu hesapta telefon numarası değiştirilemez.', {
                reasonCode: 'separate_buyer_phone_locked',
            });
        }
        const switched = await switchToExistingPhoneAccount(request, uid, phone);
        if (switched) {
            await ref.delete();
            return switched;
        }
        // An account that only typed this number does not keep it from the one that proved it.
        await provenClaimOwner(phone, uid);
        await (0, phone_identity_registry_1.claimVerifiedPhoneIdentity)({ uid, phoneE164: phone, roles: ['customer'], proven: true });
        const userRef = db().collection('users').doc(uid);
        const providerRef = db().collection('providers').doc(uid);
        const provider = await providerRef.get();
        const token = request.auth?.token;
        const settled = await (0, provider_form_account_1.onPhoneVerifiedInSession)({
            uid,
            phone,
            signInProvider: String(token?.firebase?.sign_in_provider ?? ''),
            user: (await userRef.get()).data(),
        });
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
        if (Object.keys(settled).length > 0)
            batch.set(userRef, settled, { merge: true });
        if (provider.exists)
            batch.set(providerRef, verifiedFields, { merge: true });
        batch.delete(ref);
        await batch.commit();
        // An usta who left the ad form and then signed in with another Google
        // address: free the number from the unused form account and tie the
        // application (name, trade) to this one. Best effort.
        const verified = await userRef
            .get()
            .then((snap) => snap.data())
            .catch(() => undefined);
        await (0, provider_form_account_1.releaseUnprovenFormPhone)(phone, uid, (0, provider_form_account_1.isProviderProfile)(verified)).catch((error) => console.error('phone verify: form account release failed', {
            message: error instanceof Error ? error.message : String(error),
        }));
        if ((0, provider_form_account_1.isProviderProfile)(verified)) {
            await matchAndBackfillProviderFromLead(uid, phone, verified).catch((error) => console.error('phone verify: lead link failed', {
                message: error instanceof Error ? error.message : String(error),
            }));
        }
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
        // Usta quick sign-up: same anonymous OTP proof, provider account instead
        // of a customer guest. Only an explicit role === 'provider' takes this path.
        if (String(request.data?.role ?? '').trim() === 'provider') {
            return provisionProviderSession(phone, request.data?.displayName, request.data?.email);
        }
        // Guest quick-start ("kayıtsız iş oluşturma", 2026-09-28): the caller has
        // no Firebase session at all — mint one tied to this verified phone
        // number so they can create a job without registering. Reuses the
        // existing phone identity claim registry so a returning guest (or a
        // guest who later completes full registration with the same phone)
        // gets the SAME uid back, not a fresh one each time.
        //
        // Each step is wrapped by guestStep so a failure names the step (production
        // incident 2026-10-03: the guest flow failed with a bare `internal` and the
        // Cloud Logging read access needed to see why was not available).
        let guestUid = await guestStep('CLAIM_LOOKUP', () => provenClaimOwner(phone));
        if (!guestUid) {
            guestUid = await guestStep('CREATE_USER', async () => {
                try {
                    const created = await admin.auth().createUser({ phoneNumber: phone });
                    return created.uid;
                }
                catch (error) {
                    if (error.code === 'auth/phone-number-already-exists') {
                        // A number typed into the usta form but never proven must not
                        // shut its real owner out of the customer flow. A product order
                        // does not need the number freed (the form account's holder gets
                        // a separate buyer account below), so the application keeps it.
                        if (request.data?.purpose !== exports.PRODUCT_ORDER_PURPOSE &&
                            (await (0, provider_form_account_1.releaseUnprovenFormPhone)(phone, '', false).catch(() => false))) {
                            return (await admin.auth().createUser({ phoneNumber: phone })).uid;
                        }
                        const existing = await admin.auth().getUserByPhoneNumber(phone);
                        return existing.uid;
                    }
                    throw error;
                }
            });
        }
        const [guestUserSnap, guestIsStaff] = await guestStep('ACCOUNT_CHECK', () => Promise.all([db().collection('users').doc(guestUid).get(), isPrivilegedAccount(guestUid)]));
        const guestUser = guestUserSnap.exists ? guestUserSnap.data() : undefined;
        const guestDecision = evaluateGuestCustomerPhoneAccount(guestUser, guestIsStaff);
        if (!guestDecision.allowed) {
            const purpose = request.data?.purpose;
            const mayOpenSeparateAccount = purpose === exports.PRODUCT_ORDER_PURPOSE ||
                purpose === exports.CUSTOMER_REQUEST_PURPOSE ||
                // Android 1.0.15 and older send no purpose at the customer sign-in.
                ((purpose === undefined || purpose === null || purpose === exports.CUSTOMER_LOGIN_PURPOSE) &&
                    (await guestStep('BUYER_LOOKUP', () => db().collection(phone_identity_registry_1.SEPARATE_BUYER_ACCOUNTS_COLLECTION).doc((0, phone_identity_registry_1.separateBuyerUid)(phone, guestUid)).get())).exists);
            if (mayOpenSeparateAccount) {
                const buyer = evaluateProductOrderPhoneAccount(guestUser, guestIsStaff);
                if (buyer.open === 'separate_buyer') {
                    return provisionSeparateBuyerSession(phone, guestUid, buyer.ownerKind);
                }
                if (buyer.open === 'none') {
                    throw new https_1.HttpsError('failed-precondition', PRODUCT_ORDER_REFUSED_MESSAGE, {
                        reasonCode: 'guest_phone_non_customer_account',
                        accountKind: 'provider',
                    });
                }
            }
            throw new https_1.HttpsError('failed-precondition', 'Bu telefon numarası bir usta veya personel hesabına bağlı. Lütfen e-posta ve şifrenizle giriş yapın.', { reasonCode: 'guest_phone_non_customer_account' });
        }
        await guestStep('CLAIM_IDENTITY', () => (0, phone_identity_registry_1.claimVerifiedPhoneIdentity)({ uid: guestUid, phoneE164: phone, roles: ['customer'], proven: true }));
        await guestStep('WRITE_USER', () => db()
            .collection('users')
            .doc(guestUid)
            .set({
            uid: guestUid,
            userType: 'customer',
            isCustomer: true,
            phoneNumber: phone,
            phoneNumberE164: phone,
            phoneVerified: true,
            phoneVerificationRequired: false,
            phoneVerifiedAt: admin.firestore.FieldValue.serverTimestamp(),
            // A member signing in again keeps their finished profile.
            ...(guestUser ? {} : { profileCompleted: false }),
            guestCreated: true,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true }));
        const customToken = await guestStep('CREATE_CUSTOM_TOKEN', () => admin.auth().createCustomToken(guestUid));
        return { ok: true, phone, customToken };
    }
    return { ok: true, phone };
}
exports.sendPhoneOtp = (0, https_1.onCall)({ region: callable_regions_1.PRODUCT_PAGE_CALLABLE_REGIONS, secrets: [...notification_secrets_1.NOTIFICATION_SMS_SECRETS] }, sendPhoneOtpHandler);
exports.verifyPhoneOtp = (0, https_1.onCall)({ region: callable_regions_1.PRODUCT_PAGE_CALLABLE_REGIONS }, verifyPhoneOtpHandler);
