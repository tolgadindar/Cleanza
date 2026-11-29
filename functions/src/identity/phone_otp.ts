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
import * as admin from 'firebase-admin';
import { createHash, randomInt } from 'crypto';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { isValidTurkishMobileE164, normalizePhoneE164 } from './phone_verification_core';
import { sendSmsNotification } from '../notifications/sms_provider';
import { NOTIFICATION_SMS_SECRETS } from '../notifications/notification_secrets';
import { claimVerifiedPhoneIdentity, phoneIdentityKey } from './phone_identity_registry';

const db = () => admin.firestore();

const CHALLENGE_COLLECTION = 'phoneOtpChallenges';
export const PHONE_OTP_VERIFIED_COLLECTION = 'phoneOtpVerified';

const OTP_TTL_MS = 5 * 60 * 1000;
export const PHONE_OTP_VERIFIED_TTL_MS = 30 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;

function hashCode(phone: string, code: string): string {
  return createHash('sha256').update(`${phone}:${code}`).digest('hex');
}

export async function sendPhoneOtpHandler(request: CallableRequest) {
  const phone = normalizePhoneE164(request.data?.phone);
  if (!phone || !isValidTurkishMobileE164(phone)) {
    throw new HttpsError('invalid-argument', 'Geçerli bir telefon numarası girin.');
  }

  const ref = db().collection(CHALLENGE_COLLECTION).doc(phone);
  const now = Date.now();
  const existing = await ref.get();
  if (existing.exists) {
    const createdAtMs = (existing.data()?.createdAt as admin.firestore.Timestamp | undefined)?.toMillis() ?? 0;
    if (now - createdAtMs < RESEND_COOLDOWN_MS) {
      throw new HttpsError('resource-exhausted', 'Lütfen tekrar denemeden önce biraz bekleyin.');
    }
  }

  const code = String(randomInt(100000, 1000000));

  // SMS gönderimi başarısız olursa bekleme kilidini hiç yazmıyoruz — aksi
  // halde yapılandırma/ağ hatası kullanıcıyı 60 saniye boyunca "resource-
  // exhausted" hatasının arkasına gizler ve gerçek hatayı hiç göremez.
  const result = await sendSmsNotification({
    toPhone: phone,
    message: `Cleanza dogrulama kodunuz: ${code}. Kod 5 dakika gecerlidir.`,
  });
  if (result.status === 'failed') {
    throw new HttpsError('unavailable', 'SMS gönderilemedi. Lütfen tekrar deneyin.');
  }
  if (result.status === 'config_missing') {
    throw new HttpsError('failed-precondition', 'SMS servisi henüz yapılandırılmadı.');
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
async function guestStep<T>(step: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('verifyPhoneOtp guest step failed', { step, message });
    throw new HttpsError('internal', 'Misafir oturumu oluşturulamadı. Lütfen tekrar deneyin.');
  }
}

export type ProviderPhoneAccountReason = 'staff' | 'not_provider' | 'approved' | 'blocked';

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
export function evaluateProviderPhoneAccount(
  userData: Record<string, unknown> | undefined,
  isStaff: boolean,
): { allowed: boolean; isNew: boolean; reason?: ProviderPhoneAccountReason } {
  if (isStaff) return { allowed: false, isNew: false, reason: 'staff' };
  if (!userData) return { allowed: true, isNew: true };
  const roles = Array.isArray(userData.roles) ? (userData.roles as unknown[]) : [];
  const isProviderAccount =
    userData.userType === 'provider' || userData.isProvider === true || roles.includes('provider');
  if (!isProviderAccount) return { allowed: false, isNew: false, reason: 'not_provider' };

  const status = String(userData.providerStatus ?? '').trim();
  if (status === 'suspended' || status === 'rejected') {
    return { allowed: false, isNew: false, reason: 'blocked' };
  }
  const approved =
    userData.isProviderApproved === true ||
    status === 'approved' ||
    userData.providerTier === 'approved' ||
    (userData.canReceiveJobs === true && userData.canSubmitOffers === true);
  if (approved) return { allowed: false, isNew: false, reason: 'approved' };
  return { allowed: true, isNew: false };
}

const PROVIDER_PHONE_CONFLICT_MESSAGES: Record<ProviderPhoneAccountReason, string> = {
  staff: 'Bu telefon numarası usta olmayan bir hesaba bağlı. Usta kaydı için farklı bir numara kullanın veya destekle iletişime geçin.',
  not_provider:
    'Bu telefon numarası usta olmayan bir hesaba bağlı. Usta kaydı için farklı bir numara kullanın veya destekle iletişime geçin.',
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
export function evaluateGuestCustomerPhoneAccount(
  userData: Record<string, unknown> | undefined,
  isStaff: boolean,
): { allowed: boolean } {
  if (isStaff) return { allowed: false };
  if (!userData) return { allowed: true };
  const roles = Array.isArray(userData.roles) ? (userData.roles as unknown[]) : [];
  const isProviderAccount =
    userData.userType === 'provider' || userData.isProvider === true || roles.includes('provider');
  return { allowed: !isProviderAccount };
}

export function sanitizeDisplayName(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[^\p{L}\p{N} .'\-]/gu, '')
    .trim()
    .slice(0, 80);
}

/**
 * Usta quick sign-up (2026-10-03): phone + SMS code only, no email/password.
 * The ad lead gave a phone number; one OTP proves possession and creates (or
 * returns) the usta account and a Firebase session for it. Grants NO
 * privilege: it writes exactly what the client e-mail sign-up writes
 * (userType/roles/isProvider + verified phone). Approval (`providerStatus`,
 * `isProviderApproved`, document approval) stays with staff; the provider
 * interview, documents and approval flow run unchanged afterwards.
 */
async function provisionProviderSession(phone: string, rawDisplayName: unknown) {
  const phoneKey = phoneIdentityKey(phone);
  const claimSnap = await guestStep('PROVIDER_CLAIM_LOOKUP', () =>
    db().collection('phone_identity_claims').doc(phoneKey).get(),
  );
  let uid = String(claimSnap.data()?.uid ?? '').trim();
  const displayName = sanitizeDisplayName(rawDisplayName);
  if (!uid) {
    uid = await guestStep('PROVIDER_CREATE_USER', async () => {
      try {
        const created = await admin.auth().createUser({
          phoneNumber: phone,
          ...(displayName ? { displayName } : {}),
        });
        return created.uid;
      } catch (error) {
        if ((error as { code?: string }).code === 'auth/phone-number-already-exists') {
          const existing = await admin.auth().getUserByPhoneNumber(phone);
          return existing.uid;
        }
        throw error;
      }
    });
  }

  const [userSnap, staffSnap] = await guestStep('PROVIDER_ACCOUNT_CHECK', () =>
    Promise.all([db().collection('users').doc(uid).get(), db().collection('staff').doc(uid).get()]),
  );
  const decision = evaluateProviderPhoneAccount(
    userSnap.exists ? (userSnap.data() as Record<string, unknown>) : undefined,
    staffSnap.exists,
  );
  if (!decision.allowed) {
    throw new HttpsError(
      'failed-precondition',
      PROVIDER_PHONE_CONFLICT_MESSAGES[decision.reason ?? 'not_provider'],
      { reasonCode: 'provider_signup_phone_conflict', reason: decision.reason ?? 'not_provider' },
    );
  }

  await guestStep('PROVIDER_CLAIM_IDENTITY', () =>
    claimVerifiedPhoneIdentity({ uid, phoneE164: phone, roles: ['provider'] }),
  );
  await guestStep('PROVIDER_WRITE_USER', () =>
    db()
      .collection('users')
      .doc(uid)
      .set(
        {
          uid,
          phoneNumber: phone,
          phoneNumberE164: phone,
          phoneVerified: true,
          phoneVerificationRequired: false,
          phoneVerifiedAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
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
        },
        { merge: true },
      ),
  );

  // Best effort: mark the CRM lead registered and backfill the name/trade it
  // already gave onto the account. Never blocks the sign-up.
  await matchAndBackfillProviderFromLead(uid, phone, userSnap.data()).catch((error) =>
    console.error('provider quick signup: lead link failed', {
      message: error instanceof Error ? error.message : String(error),
    }),
  );

  const customToken = await guestStep('PROVIDER_CREATE_CUSTOM_TOKEN', () =>
    admin.auth().createCustomToken(uid),
  );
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
export async function matchAndBackfillProviderFromLead(
  uid: string,
  phone: string,
  existingUser: Record<string, unknown> | undefined,
): Promise<void> {
  const leads = await db().collection('provider_quick_leads').where('phone', '==', phone).limit(5).get();
  if (leads.empty) return;
  const leadWithName = leads.docs.find((doc) => sanitizeDisplayName(doc.data().fullName));
  const existingName =
    sanitizeDisplayName(existingUser?.fullName) || sanitizeDisplayName(existingUser?.displayName);
  const existingCategory = String(existingUser?.primaryCategory ?? '').trim();
  const userBackfill: Record<string, unknown> = {};
  if (leadWithName && !existingName) {
    const leadName = sanitizeDisplayName(leadWithName.data().fullName);
    userBackfill.fullName = leadName;
    userBackfill.displayName = leadName;
  }
  if (leadWithName && !existingCategory) {
    const trades = (leadWithName.data().trades as unknown[] | undefined) ?? [];
    const firstTrade = typeof trades[0] === 'string' ? trades[0].trim() : '';
    if (firstTrade) userBackfill.primaryCategory = firstTrade;
  }
  await Promise.all([
    ...leads.docs.map((doc) =>
      doc.ref.set(
        {
          status: 'registered',
          registeredUid: uid,
          registeredAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      ),
    ),
    ...(Object.keys(userBackfill).length > 0
      ? [db().collection('users').doc(uid).set(userBackfill, { merge: true })]
      : []),
  ]);
}

export async function verifyPhoneOtpHandler(request: CallableRequest) {
  const phone = normalizePhoneE164(request.data?.phone);
  const code = String(request.data?.code ?? '').trim();
  if (!phone || !code) throw new HttpsError('invalid-argument', 'Telefon ve kod zorunludur.');

  const ref = db().collection(CHALLENGE_COLLECTION).doc(phone);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('failed-precondition', 'Önce doğrulama kodu isteyin.');
  const data = snap.data() ?? {};

  const attempts = Number(data.attempts ?? 0);
  if (attempts >= MAX_ATTEMPTS) {
    throw new HttpsError('resource-exhausted', 'Deneme limiti aşıldı. Yeni kod isteyin.');
  }
  const expiresAtMs = (data.expiresAt as admin.firestore.Timestamp | undefined)?.toMillis() ?? 0;
  if (Date.now() > expiresAtMs) {
    throw new HttpsError('failed-precondition', 'Kodun süresi doldu. Yeni kod isteyin.');
  }
  if (data.codeHash !== hashCode(phone, code)) {
    await ref.update({ attempts: admin.firestore.FieldValue.increment(1) });
    throw new HttpsError('invalid-argument', 'Kod hatalı.');
  }

  const now = Date.now();
  const uid = String(request.auth?.uid ?? '').trim();
  if (uid) {
    await claimVerifiedPhoneIdentity({ uid, phoneE164: phone, roles: ['customer'] });
    const userRef = db().collection('users').doc(uid);
    const providerRef = db().collection('providers').doc(uid);
    const provider = await providerRef.get();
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
    if (provider.exists) batch.set(providerRef, verifiedFields, { merge: true });
    batch.delete(ref);
    await batch.commit();
  } else {
    await ref.delete();
    await db()
      .collection(PHONE_OTP_VERIFIED_COLLECTION)
      .doc(phone)
      .set({
        phone,
        verifiedAt: admin.firestore.FieldValue.serverTimestamp(),
        expiresAt: admin.firestore.Timestamp.fromMillis(now + PHONE_OTP_VERIFIED_TTL_MS),
      });

    // Usta quick sign-up: same anonymous OTP proof, provider account instead
    // of a customer guest. Only an explicit role === 'provider' takes this path.
    if (String(request.data?.role ?? '').trim() === 'provider') {
      return provisionProviderSession(phone, request.data?.displayName);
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
    const phoneKey = phoneIdentityKey(phone);
    const claimSnap = await guestStep('CLAIM_LOOKUP', () =>
      db().collection('phone_identity_claims').doc(phoneKey).get(),
    );
    let guestUid = String(claimSnap.data()?.uid ?? '').trim();
    if (!guestUid) {
      guestUid = await guestStep('CREATE_USER', async () => {
        try {
          const created = await admin.auth().createUser({ phoneNumber: phone });
          return created.uid;
        } catch (error) {
          if ((error as { code?: string }).code === 'auth/phone-number-already-exists') {
            const existing = await admin.auth().getUserByPhoneNumber(phone);
            return existing.uid;
          }
          throw error;
        }
      });
    }
    const [guestUserSnap, guestStaffSnap] = await guestStep('ACCOUNT_CHECK', () =>
      Promise.all([
        db().collection('users').doc(guestUid).get(),
        db().collection('staff').doc(guestUid).get(),
      ]),
    );
    const guestDecision = evaluateGuestCustomerPhoneAccount(
      guestUserSnap.exists ? (guestUserSnap.data() as Record<string, unknown>) : undefined,
      guestStaffSnap.exists,
    );
    if (!guestDecision.allowed) {
      throw new HttpsError(
        'failed-precondition',
        'Bu telefon numarası bir usta veya personel hesabına bağlı. Lütfen e-posta ve şifrenizle giriş yapın.',
        { reasonCode: 'guest_phone_non_customer_account' },
      );
    }
    await guestStep('CLAIM_IDENTITY', () =>
      claimVerifiedPhoneIdentity({ uid: guestUid, phoneE164: phone, roles: ['customer'] }),
    );
    await guestStep('WRITE_USER', () =>
      db()
        .collection('users')
        .doc(guestUid)
        .set(
          {
            uid: guestUid,
            userType: 'customer',
            isCustomer: true,
            phoneNumber: phone,
            phoneNumberE164: phone,
            phoneVerified: true,
            phoneVerificationRequired: false,
            phoneVerifiedAt: admin.firestore.FieldValue.serverTimestamp(),
            profileCompleted: false,
            guestCreated: true,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true },
        ),
    );
    const customToken = await guestStep('CREATE_CUSTOM_TOKEN', () =>
      admin.auth().createCustomToken(guestUid),
    );
    return { ok: true, phone, customToken };
  }
  return { ok: true, phone };
}

export const sendPhoneOtp = onCall({ secrets: [...NOTIFICATION_SMS_SECRETS] }, sendPhoneOtpHandler);
export const verifyPhoneOtp = onCall(verifyPhoneOtpHandler);
