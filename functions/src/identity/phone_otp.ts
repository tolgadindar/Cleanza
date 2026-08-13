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
import { claimVerifiedPhoneIdentity } from './phone_identity_registry';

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
  }
  return { ok: true, phone };
}

export const sendPhoneOtp = onCall({ secrets: [...NOTIFICATION_SMS_SECRETS] }, sendPhoneOtpHandler);
export const verifyPhoneOtp = onCall(verifyPhoneOtpHandler);
