/**
 * Shared real-SMS OTP delivery for job completion and team milestone
 * approval. Mirrors the hash-not-plaintext pattern already used by
 * identity/phone_otp.ts, but scoped to a job/milestone id rather than a
 * phone-verification challenge — these are a different concept (confirming
 * a specific piece of work, not proving phone ownership) so they get their
 * own small collection-free storage (hash lives directly on the job /
 * milestone doc) instead of reusing phoneOtpChallenges.
 */
import { createHash, randomInt } from 'crypto';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { sendSmsNotification } from '../notifications/sms_provider';

const db = () => adminFirestore();

export function generateOtpCode(): string {
  return String(randomInt(100000, 1000000));
}

/** scopeId should be stable and unique per job/milestone (e.g. jobId, or `${teamProjectId}_${milestoneId}`). */
export function hashOtpCode(scopeId: string, code: string): string {
  return createHash('sha256').update(`${scopeId}:${code}`).digest('hex');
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
