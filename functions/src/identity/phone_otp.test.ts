import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'identity', 'phone_otp.ts'), 'utf8');

describe('P0: registration phone OTP (Netgsm-backed) — replaces Firebase phone-auth, which Turkish carriers filter', () => {
  it('never stores or compares the plaintext code — only a hash', () => {
    assert.match(src, /codeHash: hashCode\(phone, code\)/);
    assert.match(src, /data\.codeHash !== hashCode\(phone, code\)/);
    assert.doesNotMatch(src, /code === data\.code\b/);
  });

  it('rate-limits resend and caps verification attempts', () => {
    assert.match(src, /RESEND_COOLDOWN_MS = 60 \* 1000/);
    assert.match(src, /now - createdAtMs < RESEND_COOLDOWN_MS/);
    assert.match(src, /MAX_ATTEMPTS = 5/);
    assert.match(src, /attempts >= MAX_ATTEMPTS/);
    assert.match(src, /attempts: admin\.firestore\.FieldValue\.increment\(1\)/);
  });

  it('the OTP challenge expires and is checked before accepting a code', () => {
    assert.match(src, /OTP_TTL_MS = 5 \* 60 \* 1000/);
    assert.match(src, /Date\.now\(\) > expiresAtMs/);
  });

  it('a wrong code never produces a verified-phone proof — the challenge is only deleted on success', () => {
    const verifyBody = src.slice(
      src.indexOf('export async function verifyPhoneOtpHandler'),
    );
    const wrongCodeBranch = verifyBody.slice(
      verifyBody.indexOf('if (data.codeHash !=='),
      verifyBody.indexOf('await ref.delete()'),
    );
    assert.match(wrongCodeBranch, /throw new HttpsError/);
    assert.doesNotMatch(wrongCodeBranch, /PHONE_OTP_VERIFIED_COLLECTION/);
  });

  it('the verified proof is short-lived, not a permanent bypass', () => {
    assert.match(src, /PHONE_OTP_VERIFIED_TTL_MS = 30 \* 60 \* 1000/);
    assert.match(src, /expiresAt: admin\.firestore\.Timestamp\.fromMillis\(now \+ PHONE_OTP_VERIFIED_TTL_MS\)/);
  });

  it('reuses the shared Turkish E.164 phone validator instead of a bespoke regex', () => {
    assert.match(src, /import \{ isValidTurkishMobileE164, normalizePhoneE164 \} from '\.\/phone_verification_core'/);
    assert.match(src, /if \(!phone \|\| !isValidTurkishMobileE164\(phone\)\)/);
  });

  it('a failed SMS send never persists the resend cooldown — otherwise a config/network failure masks itself as resource-exhausted on retry', () => {
    const sendBody = src.slice(
      src.indexOf('export async function sendPhoneOtpHandler'),
      src.indexOf('export async function verifyPhoneOtpHandler'),
    );
    const sendCallIndex = sendBody.indexOf('await sendSmsNotification(');
    const refSetIndex = sendBody.indexOf('await ref.set(');
    assert.ok(sendCallIndex > 0, 'sendSmsNotification call not found');
    assert.ok(refSetIndex > 0, 'ref.set call not found');
    assert.ok(
      sendCallIndex < refSetIndex,
      'the challenge/cooldown doc must only be written after a successful send',
    );
  });

  it('sendPhoneOtp declares the Netgsm secrets it needs at runtime', () => {
    assert.match(src, /onCall\(\{ secrets: \[\.\.\.NOTIFICATION_SMS_SECRETS\] \}, sendPhoneOtpHandler\)/);
  });

  it('both callables are registered in index.ts', () => {
    const indexSrc = readFileSync(join(root, 'src', 'index.ts'), 'utf8');
    assert.match(indexSrc, /sendPhoneOtp/);
    assert.match(indexSrc, /verifyPhoneOtp/);
  });

  it('authenticated verification updates the account server-side and claims the phone identity', () => {
    const verifyBody = src.slice(src.indexOf('export async function verifyPhoneOtpHandler'));
    assert.match(verifyBody, /const uid = String\(request\.auth\?\.uid/);
    assert.match(verifyBody, /await claimVerifiedPhoneIdentity\(\{ uid, phoneE164: phone/);
    assert.match(verifyBody, /phoneVerified: true/);
    assert.match(verifyBody, /batch\.set\(userRef, verifiedFields/);
    assert.match(verifyBody, /batch\.delete\(ref\)/);
  });

  it('phoneOtpChallenges and phoneOtpVerified are denied to clients in firestore.rules (server-write-only)', () => {
    const rulesSrc = readFileSync(join(root, '..', 'firestore.rules'), 'utf8');
    const challengeBlock = rulesSrc.slice(
      rulesSrc.indexOf('match /phoneOtpChallenges/'),
      rulesSrc.indexOf('match /phoneOtpChallenges/') + 150,
    );
    assert.match(challengeBlock, /allow read, write: if false/);
    const verifiedBlock = rulesSrc.slice(
      rulesSrc.indexOf('match /phoneOtpVerified/'),
      rulesSrc.indexOf('match /phoneOtpVerified/') + 150,
    );
    assert.match(verifiedBlock, /allow write: if false/);
  });
});
