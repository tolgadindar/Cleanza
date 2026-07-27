/**
 * Phase 20 P1 — Server-authoritative phone verification (never trust client flags).
 */
import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';

const db = () => adminFirestore();

export function text(value: unknown): string {
  return String(value ?? '').trim();
}

/** Normalize Turkish mobile numbers to E.164 (+90...). */
export function normalizePhoneE164(raw: unknown): string | null {
  const input = text(raw).replace(/[\s().-]/g, '');
  if (!input) return null;
  let digits = input;
  if (digits.startsWith('+')) {
    digits = digits.slice(1);
  } else if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('90') && digits.length === 12) {
    return `+${digits}`;
  }
  if (digits.startsWith('0') && digits.length === 11) {
    return `+90${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith('5')) {
    return `+90${digits}`;
  }
  if (input.startsWith('+') && digits.length >= 10) {
    return `+${digits}`;
  }
  return null;
}

export function isValidTurkishMobileE164(phone: string | null): boolean {
  if (!phone) return false;
  return /^\+905\d{9}$/.test(phone);
}

function toMs(value: unknown): number | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate().getTime();
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

export type TrustedPhoneState = {
  uid: string;
  phoneVerified: boolean;
  phoneNumberE164: string | null;
  phoneVerifiedAt: string | null;
  source: 'user_doc' | 'auth_phone' | 'unverified';
};

export async function loadTrustedPhoneState(
  uid: string,
  authPhone?: string | null,
): Promise<TrustedPhoneState> {
  const snap = await db().collection('users').doc(uid).get();
  const user = (snap.data() ?? {}) as Record<string, unknown>;
  const docPhone = normalizePhoneE164(user.phoneNumberE164 ?? user.phoneNumber);
  const authNormalized = normalizePhoneE164(authPhone);
  const docVerified =
    user.phoneVerified === true || user.phoneVerifiedAt != null;
  const authTrusted =
    authNormalized != null &&
    isValidTurkishMobileE164(authNormalized) &&
    (docPhone == null || docPhone === authNormalized);

  const verified = docVerified || authTrusted;
  const phone = docPhone ?? (authTrusted ? authNormalized : null);
  return {
    uid,
    phoneVerified: verified,
    phoneNumberE164: phone,
    phoneVerifiedAt: toMs(user.phoneVerifiedAt)
      ? new Date(toMs(user.phoneVerifiedAt)!).toISOString()
      : null,
    source: docVerified ? 'user_doc' : authTrusted ? 'auth_phone' : 'unverified',
  };
}

export async function assertCustomerCanPublishJob(
  uid: string,
  authPhone?: string | null,
  opts?: { isEmergency?: boolean },
): Promise<TrustedPhoneState> {
  const state = await loadTrustedPhoneState(uid, authPhone);
  if (!state.phoneVerified) {
    throw new HttpsError(
      'failed-precondition',
      opts?.isEmergency
        ? 'Acil talepler için de telefon doğrulaması gereklidir.'
        : 'İlk iş talebinizi yayınlamadan önce telefon numaranızı doğrulayın.',
      { reasonCode: 'phone_verification_required' },
    );
  }
  return state;
}

export async function assertProviderCanSubmitOffer(
  uid: string,
  authPhone?: string | null,
): Promise<TrustedPhoneState> {
  const state = await loadTrustedPhoneState(uid, authPhone);
  if (!state.phoneVerified) {
    throw new HttpsError(
      'failed-precondition',
      'İlk teklifinizi göndermeden önce telefon numaranızı doğrulayın.',
      { reasonCode: 'provider_phone_verification_required' },
    );
  }
  return state;
}
