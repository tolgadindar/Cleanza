import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { evaluateGuestCustomerPhoneAccount, evaluateProviderPhoneAccount } from './phone_otp';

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
    assert.match(src, /sendPhoneOtp = onCall\(\s*\{ region: PRODUCT_PAGE_CALLABLE_REGIONS, secrets: \[\.\.\.NOTIFICATION_SMS_SECRETS\] \},\s*sendPhoneOtpHandler,\s*\)/);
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

  it('guest (no Firebase session) verification mints a customToken so the client can sign in', () => {
    const verifyBody = src.slice(src.indexOf('export async function verifyPhoneOtpHandler'));
    // The guest branch is the `else` of `if (uid)`; the token must be created
    // and returned there — without it the client ends up with no session.
    const guestBranch = verifyBody.slice(verifyBody.indexOf('} else {'));
    assert.match(guestBranch, /admin\.auth\(\)\.createCustomToken\(guestUid\)/);
    assert.match(guestBranch, /return \{ ok: true, phone, customToken \}/);
  });

  describe('usta quick sign-up (phone + SMS code only)', () => {
    const verifyBody = src.slice(src.indexOf('export async function verifyPhoneOtpHandler'));
    const providerBody = src.slice(
      src.indexOf('async function provisionProviderSession'),
      src.indexOf('export async function verifyPhoneOtpHandler'),
    );

    it('is only taken for an explicit role=provider on the anonymous path', () => {
      assert.match(verifyBody, /request\.data\?\.role \?\? ''\)\.trim\(\) === 'provider'/);
      assert.match(
        verifyBody,
        /return provisionProviderSession\(phone, request\.data\?\.displayName, request\.data\?\.email\)/,
      );
      // The authenticated (uid) branch never reads `role`.
      const authedBranch = verifyBody.slice(0, verifyBody.indexOf('} else {'));
      assert.doesNotMatch(authedBranch, /request\.data\?\.role/);
    });

    it('grants no approval or privilege - approval stays with staff', () => {
      // 'pending_review' only puts a new usta in the CRM "waiting" queue (owner,
      // Oct 2026). It is not an approval; no other status may be written here.
      const code = providerBody.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      assert.deepEqual(code.match(/providerStatus\b[^,\n]*/g), ["providerStatus: 'pending_review'"]);
      assert.doesNotMatch(code, /['"]approved['"]/);
      for (const forbidden of [
        'isProviderApproved',
        'documentsApproved',
        'interviewCompleted',
        'canSubmitOffers',
        'canReceiveJobs',
        'staffRole',
        'isAdmin',
      ]) {
        assert.ok(!providerBody.includes(forbidden), `provider sign-up must not write ${forbidden}`);
      }
      assert.match(providerBody, /userType: 'provider'/);
      assert.match(providerBody, /roles: \['provider'\]/);
    });

    it('creates the profile fields only for a brand-new account, never overwrites an existing usta', () => {
      assert.match(providerBody, /\.\.\.\(decision\.isNew\s*\?\s*\{/);
      assert.match(providerBody, /claimVerifiedPhoneIdentity\(\{ uid, phoneE164: phone, roles: \['provider'\], proven: true \}\)/);
    });

    it('mints a customToken and keeps the customer guest path untouched', () => {
      assert.match(providerBody, /createCustomToken\(uid\)/);
      assert.match(verifyBody, /createCustomToken\(guestUid\)/);
      assert.match(verifyBody, /return \{ ok: true, phone, customToken \}/);
    });

    it('evaluateProviderPhoneAccount: new phone and an usta still being onboarded are allowed', () => {
      assert.deepEqual(evaluateProviderPhoneAccount(undefined, false), { allowed: true, isNew: true });
      assert.deepEqual(evaluateProviderPhoneAccount({ userType: 'provider' }, false), { allowed: true, isNew: false });
      assert.deepEqual(evaluateProviderPhoneAccount({ isProvider: true }, false), { allowed: true, isNew: false });
      assert.deepEqual(
        evaluateProviderPhoneAccount({ roles: ['provider'], providerStatus: 'pending_review' }, false),
        { allowed: true, isNew: false },
      );
    });

    it('evaluateProviderPhoneAccount: a customer or staff account is never reused', () => {
      assert.equal(evaluateProviderPhoneAccount({ userType: 'customer', roles: ['customer'] }, false).reason, 'not_provider');
      assert.equal(evaluateProviderPhoneAccount({ userType: 'customer', guestCreated: true }, false).allowed, false);
      assert.equal(evaluateProviderPhoneAccount({ userType: 'provider' }, true).reason, 'staff');
      assert.equal(evaluateProviderPhoneAccount(undefined, true).allowed, false);
    });

    it('evaluateProviderPhoneAccount: an APPROVED usta can not be signed in by SMS alone (SIM-swap safety)', () => {
      for (const approved of [
        { userType: 'provider', providerStatus: 'approved' },
        { userType: 'provider', isProviderApproved: true },
        { userType: 'provider', providerTier: 'approved' },
        { userType: 'provider', canReceiveJobs: true, canSubmitOffers: true },
      ]) {
        const result = evaluateProviderPhoneAccount(approved, false);
        assert.equal(result.allowed, false);
        assert.equal(result.reason, 'approved');
      }
    });

    it('evaluateProviderPhoneAccount: suspended or rejected ustas are sent to support', () => {
      assert.equal(evaluateProviderPhoneAccount({ userType: 'provider', providerStatus: 'suspended' }, false).reason, 'blocked');
      assert.equal(evaluateProviderPhoneAccount({ userType: 'provider', providerStatus: 'rejected' }, false).reason, 'blocked');
    });

    it('marks the CRM lead registered best-effort (never blocks the sign-up)', () => {
      assert.match(providerBody, /status: 'registered'/);
      assert.match(providerBody, /provider_quick_leads/);
      // The failure is caught and only logged, so the sign-up goes on.
      assert.match(
        providerBody,
        /await matchAndBackfillProviderFromLead\(uid, phone, userSnap\.data\(\)\)\.catch\(\(error\) =>\s*console\.error\(/,
      );
    });
  });

  describe('customer guest quick-start never signs in a usta or staff account', () => {
    const verifyBody = src.slice(src.indexOf('export async function verifyPhoneOtpHandler'));
    const guestBranch = verifyBody.slice(verifyBody.indexOf('// Guest quick-start'));

    it('checks the account before the claim, the write and the token', () => {
      const check = guestBranch.indexOf("guestStep('ACCOUNT_CHECK'");
      assert.ok(check > 0, 'account check exists');
      assert.ok(check < guestBranch.indexOf("guestStep('CLAIM_IDENTITY'"));
      assert.ok(check < guestBranch.indexOf("guestStep('WRITE_USER'"));
      assert.ok(check < guestBranch.indexOf('createCustomToken(guestUid)'));
      assert.match(guestBranch, /guest_phone_non_customer_account/);
    });

    it('evaluateGuestCustomerPhoneAccount: new phone and customers are allowed', () => {
      assert.equal(evaluateGuestCustomerPhoneAccount(undefined, false).allowed, true);
      assert.equal(evaluateGuestCustomerPhoneAccount({ userType: 'customer', guestCreated: true }, false).allowed, true);
      assert.equal(evaluateGuestCustomerPhoneAccount({ userType: 'customer', roles: ['customer'] }, false).allowed, true);
    });

    it('evaluateGuestCustomerPhoneAccount: usta, dual-role and staff accounts are refused', () => {
      assert.equal(evaluateGuestCustomerPhoneAccount({ userType: 'provider' }, false).allowed, false);
      assert.equal(evaluateGuestCustomerPhoneAccount({ userType: 'customer', isProvider: true }, false).allowed, false);
      assert.equal(evaluateGuestCustomerPhoneAccount({ roles: ['customer', 'provider'] }, false).allowed, false);
      assert.equal(evaluateGuestCustomerPhoneAccount({ userType: 'customer' }, true).allowed, false);
      assert.equal(evaluateGuestCustomerPhoneAccount(undefined, true).allowed, false);
    });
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
    // Belge kimliği telefon numarası: kayıt akışı tek belge okur, listeleme kapalı.
    assert.match(verifiedBlock, /allow get: if true/);
    assert.match(verifiedBlock, /allow list: if false/);
    assert.doesNotMatch(verifiedBlock, /allow read/);
  });
});
