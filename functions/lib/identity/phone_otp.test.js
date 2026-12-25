"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const phone_otp_1 = require("./phone_otp");
const root = (0, node_path_1.join)(__dirname, '..', '..');
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'identity', 'phone_otp.ts'), 'utf8');
(0, node_test_1.describe)('P0: registration phone OTP (Netgsm-backed) — replaces Firebase phone-auth, which Turkish carriers filter', () => {
    (0, node_test_1.it)('never stores or compares the plaintext code — only a hash', () => {
        strict_1.default.match(src, /codeHash: hashCode\(phone, code\)/);
        strict_1.default.match(src, /data\.codeHash !== hashCode\(phone, code\)/);
        strict_1.default.doesNotMatch(src, /code === data\.code\b/);
    });
    (0, node_test_1.it)('rate-limits resend and caps verification attempts', () => {
        strict_1.default.match(src, /RESEND_COOLDOWN_MS = 60 \* 1000/);
        strict_1.default.match(src, /now - createdAtMs < RESEND_COOLDOWN_MS/);
        strict_1.default.match(src, /MAX_ATTEMPTS = 5/);
        strict_1.default.match(src, /attempts >= MAX_ATTEMPTS/);
        strict_1.default.match(src, /attempts: admin\.firestore\.FieldValue\.increment\(1\)/);
    });
    (0, node_test_1.it)('the OTP challenge expires and is checked before accepting a code', () => {
        strict_1.default.match(src, /OTP_TTL_MS = 5 \* 60 \* 1000/);
        strict_1.default.match(src, /Date\.now\(\) > expiresAtMs/);
    });
    (0, node_test_1.it)('a wrong code never produces a verified-phone proof — the challenge is only deleted on success', () => {
        const verifyBody = src.slice(src.indexOf('export async function verifyPhoneOtpHandler'));
        const wrongCodeBranch = verifyBody.slice(verifyBody.indexOf('if (data.codeHash !=='), verifyBody.indexOf('await ref.delete()'));
        strict_1.default.match(wrongCodeBranch, /throw new HttpsError/);
        strict_1.default.doesNotMatch(wrongCodeBranch, /PHONE_OTP_VERIFIED_COLLECTION/);
    });
    (0, node_test_1.it)('the verified proof is short-lived, not a permanent bypass', () => {
        strict_1.default.match(src, /PHONE_OTP_VERIFIED_TTL_MS = 30 \* 60 \* 1000/);
        strict_1.default.match(src, /expiresAt: admin\.firestore\.Timestamp\.fromMillis\(now \+ PHONE_OTP_VERIFIED_TTL_MS\)/);
    });
    (0, node_test_1.it)('reuses the shared Turkish E.164 phone validator instead of a bespoke regex', () => {
        strict_1.default.match(src, /import \{ isValidTurkishMobileE164, normalizePhoneE164 \} from '\.\/phone_verification_core'/);
        strict_1.default.match(src, /if \(!phone \|\| !isValidTurkishMobileE164\(phone\)\)/);
    });
    (0, node_test_1.it)('a failed SMS send never persists the resend cooldown — otherwise a config/network failure masks itself as resource-exhausted on retry', () => {
        const sendBody = src.slice(src.indexOf('export async function sendPhoneOtpHandler'), src.indexOf('export async function verifyPhoneOtpHandler'));
        const sendCallIndex = sendBody.indexOf('await sendSmsNotification(');
        const refSetIndex = sendBody.indexOf('await ref.set(');
        strict_1.default.ok(sendCallIndex > 0, 'sendSmsNotification call not found');
        strict_1.default.ok(refSetIndex > 0, 'ref.set call not found');
        strict_1.default.ok(sendCallIndex < refSetIndex, 'the challenge/cooldown doc must only be written after a successful send');
    });
    (0, node_test_1.it)('sendPhoneOtp declares the Netgsm secrets it needs at runtime', () => {
        strict_1.default.match(src, /sendPhoneOtp = onCall\(\s*\{ region: PRODUCT_PAGE_CALLABLE_REGIONS, secrets: \[\.\.\.NOTIFICATION_SMS_SECRETS\] \},\s*sendPhoneOtpHandler,\s*\)/);
    });
    (0, node_test_1.it)('both callables are registered in index.ts', () => {
        const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'index.ts'), 'utf8');
        strict_1.default.match(indexSrc, /sendPhoneOtp/);
        strict_1.default.match(indexSrc, /verifyPhoneOtp/);
    });
    (0, node_test_1.it)('authenticated verification updates the account server-side and claims the phone identity', () => {
        const verifyBody = src.slice(src.indexOf('export async function verifyPhoneOtpHandler'));
        strict_1.default.match(verifyBody, /const uid = String\(request\.auth\?\.uid/);
        strict_1.default.match(verifyBody, /await claimVerifiedPhoneIdentity\(\{ uid, phoneE164: phone/);
        strict_1.default.match(verifyBody, /phoneVerified: true/);
        strict_1.default.match(verifyBody, /batch\.set\(userRef, verifiedFields/);
        strict_1.default.match(verifyBody, /batch\.delete\(ref\)/);
    });
    (0, node_test_1.it)('guest (no Firebase session) verification mints a customToken so the client can sign in', () => {
        const verifyBody = src.slice(src.indexOf('export async function verifyPhoneOtpHandler'));
        // The guest branch is the `else` of `if (uid)`; the token must be created
        // and returned there — without it the client ends up with no session.
        const guestBranch = verifyBody.slice(verifyBody.indexOf('} else {'));
        strict_1.default.match(guestBranch, /admin\.auth\(\)\.createCustomToken\(guestUid\)/);
        strict_1.default.match(guestBranch, /return \{ ok: true, phone, customToken \}/);
    });
    (0, node_test_1.describe)('usta quick sign-up (phone + SMS code only)', () => {
        const verifyBody = src.slice(src.indexOf('export async function verifyPhoneOtpHandler'));
        const providerBody = src.slice(src.indexOf('async function provisionProviderSession'), src.indexOf('export async function verifyPhoneOtpHandler'));
        (0, node_test_1.it)('is only taken for an explicit role=provider on the anonymous path', () => {
            strict_1.default.match(verifyBody, /request\.data\?\.role \?\? ''\)\.trim\(\) === 'provider'/);
            strict_1.default.match(verifyBody, /return provisionProviderSession\(phone, request\.data\?\.displayName, request\.data\?\.email\)/);
            // The authenticated (uid) branch never reads `role`.
            const authedBranch = verifyBody.slice(0, verifyBody.indexOf('} else {'));
            strict_1.default.doesNotMatch(authedBranch, /request\.data\?\.role/);
        });
        (0, node_test_1.it)('grants no approval or privilege - approval stays with staff', () => {
            // 'pending_review' only puts a new usta in the CRM "waiting" queue (owner,
            // Oct 2026). It is not an approval; no other status may be written here.
            const code = providerBody.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
            strict_1.default.deepEqual(code.match(/providerStatus\b[^,\n]*/g), ["providerStatus: 'pending_review'"]);
            strict_1.default.doesNotMatch(code, /['"]approved['"]/);
            for (const forbidden of [
                'isProviderApproved',
                'documentsApproved',
                'interviewCompleted',
                'canSubmitOffers',
                'canReceiveJobs',
                'staffRole',
                'isAdmin',
            ]) {
                strict_1.default.ok(!providerBody.includes(forbidden), `provider sign-up must not write ${forbidden}`);
            }
            strict_1.default.match(providerBody, /userType: 'provider'/);
            strict_1.default.match(providerBody, /roles: \['provider'\]/);
        });
        (0, node_test_1.it)('creates the profile fields only for a brand-new account, never overwrites an existing usta', () => {
            strict_1.default.match(providerBody, /\.\.\.\(decision\.isNew\s*\?\s*\{/);
            strict_1.default.match(providerBody, /claimVerifiedPhoneIdentity\(\{ uid, phoneE164: phone, roles: \['provider'\], proven: true \}\)/);
        });
        (0, node_test_1.it)('mints a customToken and keeps the customer guest path untouched', () => {
            strict_1.default.match(providerBody, /createCustomToken\(uid\)/);
            strict_1.default.match(verifyBody, /createCustomToken\(guestUid\)/);
            strict_1.default.match(verifyBody, /return \{ ok: true, phone, customToken \}/);
        });
        (0, node_test_1.it)('evaluateProviderPhoneAccount: new phone and an usta still being onboarded are allowed', () => {
            strict_1.default.deepEqual((0, phone_otp_1.evaluateProviderPhoneAccount)(undefined, false), { allowed: true, isNew: true });
            strict_1.default.deepEqual((0, phone_otp_1.evaluateProviderPhoneAccount)({ userType: 'provider' }, false), { allowed: true, isNew: false });
            strict_1.default.deepEqual((0, phone_otp_1.evaluateProviderPhoneAccount)({ isProvider: true }, false), { allowed: true, isNew: false });
            strict_1.default.deepEqual((0, phone_otp_1.evaluateProviderPhoneAccount)({ roles: ['provider'], providerStatus: 'pending_review' }, false), { allowed: true, isNew: false });
        });
        (0, node_test_1.it)('evaluateProviderPhoneAccount: a customer or staff account is never reused', () => {
            strict_1.default.equal((0, phone_otp_1.evaluateProviderPhoneAccount)({ userType: 'customer', roles: ['customer'] }, false).reason, 'not_provider');
            strict_1.default.equal((0, phone_otp_1.evaluateProviderPhoneAccount)({ userType: 'customer', guestCreated: true }, false).allowed, false);
            strict_1.default.equal((0, phone_otp_1.evaluateProviderPhoneAccount)({ userType: 'provider' }, true).reason, 'staff');
            strict_1.default.equal((0, phone_otp_1.evaluateProviderPhoneAccount)(undefined, true).allowed, false);
        });
        (0, node_test_1.it)('evaluateProviderPhoneAccount: an APPROVED usta can not be signed in by SMS alone (SIM-swap safety)', () => {
            for (const approved of [
                { userType: 'provider', providerStatus: 'approved' },
                { userType: 'provider', isProviderApproved: true },
                { userType: 'provider', providerTier: 'approved' },
                { userType: 'provider', canReceiveJobs: true, canSubmitOffers: true },
            ]) {
                const result = (0, phone_otp_1.evaluateProviderPhoneAccount)(approved, false);
                strict_1.default.equal(result.allowed, false);
                strict_1.default.equal(result.reason, 'approved');
            }
        });
        (0, node_test_1.it)('evaluateProviderPhoneAccount: suspended or rejected ustas are sent to support', () => {
            strict_1.default.equal((0, phone_otp_1.evaluateProviderPhoneAccount)({ userType: 'provider', providerStatus: 'suspended' }, false).reason, 'blocked');
            strict_1.default.equal((0, phone_otp_1.evaluateProviderPhoneAccount)({ userType: 'provider', providerStatus: 'rejected' }, false).reason, 'blocked');
        });
        (0, node_test_1.it)('marks the CRM lead registered best-effort (never blocks the sign-up)', () => {
            strict_1.default.match(providerBody, /status: 'registered'/);
            strict_1.default.match(providerBody, /provider_quick_leads/);
            // The failure is caught and only logged, so the sign-up goes on.
            strict_1.default.match(providerBody, /await matchAndBackfillProviderFromLead\(uid, phone, userSnap\.data\(\)\)\.catch\(\(error\) =>\s*console\.error\(/);
        });
    });
    (0, node_test_1.describe)('customer guest quick-start never signs in a usta or staff account', () => {
        const verifyBody = src.slice(src.indexOf('export async function verifyPhoneOtpHandler'));
        const guestBranch = verifyBody.slice(verifyBody.indexOf('// Guest quick-start'));
        (0, node_test_1.it)('checks the account before the claim, the write and the token', () => {
            const check = guestBranch.indexOf("guestStep('ACCOUNT_CHECK'");
            strict_1.default.ok(check > 0, 'account check exists');
            strict_1.default.ok(check < guestBranch.indexOf("guestStep('CLAIM_IDENTITY'"));
            strict_1.default.ok(check < guestBranch.indexOf("guestStep('WRITE_USER'"));
            strict_1.default.ok(check < guestBranch.indexOf('createCustomToken(guestUid)'));
            strict_1.default.match(guestBranch, /guest_phone_non_customer_account/);
        });
        (0, node_test_1.it)('evaluateGuestCustomerPhoneAccount: new phone and customers are allowed', () => {
            strict_1.default.equal((0, phone_otp_1.evaluateGuestCustomerPhoneAccount)(undefined, false).allowed, true);
            strict_1.default.equal((0, phone_otp_1.evaluateGuestCustomerPhoneAccount)({ userType: 'customer', guestCreated: true }, false).allowed, true);
            strict_1.default.equal((0, phone_otp_1.evaluateGuestCustomerPhoneAccount)({ userType: 'customer', roles: ['customer'] }, false).allowed, true);
        });
        (0, node_test_1.it)('evaluateGuestCustomerPhoneAccount: usta, dual-role and staff accounts are refused', () => {
            strict_1.default.equal((0, phone_otp_1.evaluateGuestCustomerPhoneAccount)({ userType: 'provider' }, false).allowed, false);
            strict_1.default.equal((0, phone_otp_1.evaluateGuestCustomerPhoneAccount)({ userType: 'customer', isProvider: true }, false).allowed, false);
            strict_1.default.equal((0, phone_otp_1.evaluateGuestCustomerPhoneAccount)({ roles: ['customer', 'provider'] }, false).allowed, false);
            strict_1.default.equal((0, phone_otp_1.evaluateGuestCustomerPhoneAccount)({ userType: 'customer' }, true).allowed, false);
            strict_1.default.equal((0, phone_otp_1.evaluateGuestCustomerPhoneAccount)(undefined, true).allowed, false);
        });
    });
    (0, node_test_1.it)('phoneOtpChallenges and phoneOtpVerified are denied to clients in firestore.rules (server-write-only)', () => {
        const rulesSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, '..', 'firestore.rules'), 'utf8');
        const challengeBlock = rulesSrc.slice(rulesSrc.indexOf('match /phoneOtpChallenges/'), rulesSrc.indexOf('match /phoneOtpChallenges/') + 150);
        strict_1.default.match(challengeBlock, /allow read, write: if false/);
        const verifiedBlock = rulesSrc.slice(rulesSrc.indexOf('match /phoneOtpVerified/'), rulesSrc.indexOf('match /phoneOtpVerified/') + 150);
        strict_1.default.match(verifiedBlock, /allow write: if false/);
        // Belge kimliği telefon numarası: kayıt akışı tek belge okur, listeleme kapalı.
        strict_1.default.match(verifiedBlock, /allow get: if true/);
        strict_1.default.match(verifiedBlock, /allow list: if false/);
        strict_1.default.doesNotMatch(verifiedBlock, /allow read/);
    });
});
