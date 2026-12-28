/**
 * Shared real-SMS OTP delivery for job completion and team milestone
 * approval. Mirrors the hash-not-plaintext pattern already used by
 * identity/phone_otp.ts, but scoped to a job/milestone id rather than a
 * phone-verification challenge — these are a different concept (confirming
 * a specific piece of work, not proving phone ownership).
 *
 * The hash and the wrong-attempt counter live in `<job|milestone>/private/otp`.
 * No rule matches that path, so clients can neither read nor write it. They
 * must never go back onto the job / milestone doc: other users can read it (a
 * 6-digit hash is cracked in under a second) and the assigned provider can
 * write its `workflow` map.
 */
import { createHash, randomInt } from 'crypto';
import type { DocumentReference } from 'firebase-admin/firestore';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { sendSmsNotification } from '../notifications/sms_provider';

const db = () => adminFirestore();

export function generateOtpCode(): string {
  return String(randomInt(100000, 1000000));
}

/** scopeId should be stable and unique per job/milestone (e.g. jobId, or `${teamProjectId}_${milestoneId}`). */
export function hashOtpCode(scopeId: string, code: string): string {
  return createHash('sha256').update(`${scopeId}:${code}`).digest('hex');
}

/** Saatlik onay kodu deneme hakkı (kaba kuvvete karşı; 1 saat deneme yoksa sayaç sıfırlanır). */
export const MAX_OTP_ATTEMPTS = 10;
export const OTP_ATTEMPT_WINDOW_MS = 60 * 60 * 1000;

export function timestampMillis(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  const t = v as { toMillis?: () => number; seconds?: number; _seconds?: number };
  if (typeof t.toMillis === 'function') return t.toMillis();
  const sec = t.seconds ?? t._seconds;
  return typeof sec === 'number' ? sec * 1000 : null;
}

/** Pencere içindeki yanlış deneme sayısı; son denemeden 1 saat geçtiyse 0. */
export function effectiveOtpAttempts(
  state: Record<string, unknown>,
  nowMs: number = Date.now(),
): number {
  const count = Number(state.otpAttemptCount ?? 0);
  if (!(count > 0)) return 0;
  const last = timestampMillis(state.lastOtpAttemptAt);
  if (last == null || nowMs - last >= OTP_ATTEMPT_WINDOW_MS) return 0;
  return count;
}

/** Server-only OTP state of a job or team milestone. */
export function otpStateRef(ownerRef: DocumentReference): DocumentReference {
  return ownerRef.collection('private').doc('otp');
}

/** Fields to merge into [otpStateRef] when a code is (re)issued. The attempt counter is kept. */
export function issuedOtpState(otp: JobOtpSendOutcome): Record<string, unknown> {
  return {
    otpCodeHash: otp.codeHash,
    otpSendStatus: otp.sendStatus,
    otpLastSentAt: adminFieldValue().serverTimestamp(),
  };
}

export type OtpVerdict = {
  outcome: 'sms' | 'test' | 'wrong' | 'locked';
  /** Wrong attempts inside the current window, this one included. */
  attempts: number;
};

/**
 * Checks a typed code and counts a wrong one, in one transaction so parallel
 * guesses cannot slip past the limit. Once locked, no code is compared, so a
 * locked caller cannot learn whether a guess was right.
 */
export async function verifyStoredOtp(params: {
  ownerRef: DocumentReference;
  scopeId: string;
  code: string;
  /** Fixed codes of test / mock jobs; never pass any for a real job. */
  testCodes?: Set<string>;
}): Promise<OtpVerdict> {
  const ref = otpStateRef(params.ownerRef);
  return ref.firestore.runTransaction(async (tx) => {
    const state = ((await tx.get(ref)).data() ?? {}) as Record<string, unknown>;
    const attempts = effectiveOtpAttempts(state);
    if (attempts >= MAX_OTP_ATTEMPTS) return { outcome: 'locked' as const, attempts };
    const storedHash = String(state.otpCodeHash ?? '').trim();
    if (storedHash && hashOtpCode(params.scopeId, params.code) === storedHash) {
      return { outcome: 'sms' as const, attempts };
    }
    if (params.testCodes?.has(params.code)) return { outcome: 'test' as const, attempts };
    tx.set(
      ref,
      { otpAttemptCount: attempts + 1, lastOtpAttemptAt: adminFieldValue().serverTimestamp() },
      { merge: true },
    );
    return { outcome: 'wrong' as const, attempts: attempts + 1 };
  });
}

export async function resolveCustomerPhone(customerId: string): Promise<string | null> {
  const snap = await db().collection('users').doc(customerId).get();
  const data = snap.data() as Record<string, unknown> | undefined;
  const phone =
    (data?.phoneNumberE164 as string | undefined) ??
    (data?.phoneNumber as string | undefined) ??
    null;
  const trimmed = phone?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

/** The usta types the code (owner decision 2026-10-07), so the customer is told to hand it over. */
export function jobOtpSms(code: string): string {
  return `Cleanza is onay kodunuz: ${code}. Isi kapatmak icin bu kodu ustaniza soyleyin.`;
}

export type JobOtpSendOutcome = {
  codeHash: string;
  sendStatus: 'sent' | 'failed' | 'config_missing' | 'no_phone';
};

/**
 * Generates a fresh code, sends it via SMS, and returns only the hash to
 * persist — callers must never store the plaintext code.
 */
export async function generateAndSendJobOtp(params: {
  scopeId: string;
  customerId: string;
  message: (code: string) => string;
}): Promise<JobOtpSendOutcome> {
  const phone = await resolveCustomerPhone(params.customerId);
  const code = generateOtpCode();
  const codeHash = hashOtpCode(params.scopeId, code);

  if (!phone) {
    console.warn('JOB_OTP_NO_PHONE', { scopeId: params.scopeId, customerId: params.customerId });
    return { codeHash, sendStatus: 'no_phone' };
  }

  const result = await sendSmsNotification({ toPhone: phone, message: params.message(code) });
  if (result.status === 'sent') {
    return { codeHash, sendStatus: 'sent' };
  }
  console.warn('JOB_OTP_SEND_FAILED', {
    scopeId: params.scopeId,
    customerId: params.customerId,
    status: result.status,
    errorCode: result.errorCode,
  });
  return { codeHash, sendStatus: result.status === 'config_missing' ? 'config_missing' : 'failed' };
}
