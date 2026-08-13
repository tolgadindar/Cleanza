"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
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
        strict_1.default.match(src, /onCall\(\{ secrets: \[\.\.\.NOTIFICATION_SMS_SECRETS\] \}, sendPhoneOtpHandler\)/);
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
    (0, node_test_1.it)('phoneOtpChallenges and phoneOtpVerified are denied to clients in firestore.rules (server-write-only)', () => {
        const rulesSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, '..', 'firestore.rules'), 'utf8');
        const challengeBlock = rulesSrc.slice(rulesSrc.indexOf('match /phoneOtpChallenges/'), rulesSrc.indexOf('match /phoneOtpChallenges/') + 150);
        strict_1.default.match(challengeBlock, /allow read, write: if false/);
        const verifiedBlock = rulesSrc.slice(rulesSrc.indexOf('match /phoneOtpVerified/'), rulesSrc.indexOf('match /phoneOtpVerified/') + 150);
        strict_1.default.match(verifiedBlock, /allow write: if false/);
    });
});
