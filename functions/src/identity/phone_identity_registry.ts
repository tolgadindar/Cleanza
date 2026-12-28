/**
 * Phase 20 P1 — One verified phone → one primary identity (transactional claim).
 */
import { createHash } from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { observeAppCheckToken } from '../security/app_check_policy';
import { isValidTurkishMobileE164, normalizePhoneE164, text } from './phone_verification_core';
import { assertUserRateLimit, RATE_LIMITS } from '../security/abuse_rate_limit';

const db = () => adminFirestore();

export function phoneIdentityKey(phoneE164: string): string {
  return createHash('sha256').update(phoneE164).digest('hex');
}

/**
 * A staff member or an approved usta who buys on the product page does it from
 * a separate customer account: one SMS code must never open the staff or usta
 * account itself. This server-only collection says whose buyer account a uid is
 * (`{ uid, ownerUid, ownerKind, phoneKey, phoneLast4 }`, document id = the
 * buyer uid). The phone claim above stays with the owner's account.
 */
export const SEPARATE_BUYER_ACCOUNTS_COLLECTION = 'separate_buyer_accounts';

export type SeparateBuyerOwnerKind = 'staff' | 'provider';

/** Always the same buyer account for the same phone and owner account. */
export function separateBuyerUid(phoneE164: string, ownerUid: string): string {
  const digest = createHash('sha256')
    .update(`separate_buyer:${phoneIdentityKey(phoneE164)}:${ownerUid}`)
    .digest('hex');
  return `sb_${digest.slice(0, 25)}`;
}

/**
 * Whether a uid is somebody's separate buyer account. Its profile carries the
 * same phone as the owner's own profile, so a lookup of "the account with this
 * phone" must skip it. Told by the uid, which only the server chooses: the
 * profile is the account holder's to write.
 */
export function isSeparateBuyerUid(uid: string): boolean {
  return /^sb_[0-9a-f]{25}$/.test(uid);
}

/** The usta or staff account behind a separate customer account, from the server-only record; '' for anyone else. */
export async function separateBuyerOwnerUid(uid: string): Promise<string> {
  if (!isSeparateBuyerUid(uid)) return '';
  const link = await db().collection(SEPARATE_BUYER_ACCOUNTS_COLLECTION).doc(uid).get();
  return text(link.data()?.ownerUid);
}

/**
 * Whether the account a phone claim names has really proven the number. A
 * claim written after an SMS code carries `proven`. Older claims do not, and
 * some of those were written by claimVerifiedPhone for a number that was only
 * typed in; they count when the account's sign-in record holds the phone or
 * its profile was marked verified for this same number (`phoneProvenBeforeEmail`
 * is such a mark too: the number was proven, and only waits to be verified
 * again from inside the account).
 */
export function isPhoneClaimProven(args: {
  claim: Record<string, unknown> | undefined;
  phone: string;
  authPhone: string;
  user: Record<string, unknown> | undefined;
}): boolean {
  if (args.claim?.proven === true) return true;
  if (args.authPhone && args.authPhone === args.phone) return true;
  const profilePhone = text(args.user?.phoneNumberE164) || text(args.user?.phoneNumber);
  const marked = args.user?.phoneVerified === true || args.user?.phoneProvenBeforeEmail === true;
  return marked && profilePhone === args.phone;
}

export async function claimVerifiedPhoneIdentity(args: {
  uid: string;
  phoneE164: string;
  roles?: string[];
  /** Only right after this uid entered the SMS code sent to the number. */
  proven?: boolean;
}): Promise<{ ok: true; claimId: string }> {
  const phone = normalizePhoneE164(args.phoneE164);
  if (!phone || !isValidTurkishMobileE164(phone)) {
    throw new HttpsError('invalid-argument', 'Geçerli bir telefon numarası gerekli.');
  }
  const key = phoneIdentityKey(phone);
  const ref = db().collection('phone_identity_claims').doc(key);
  await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) {
      const owner = text(snap.data()?.uid);
      if (owner && owner !== args.uid) {
        throw new HttpsError(
          'already-exists',
          'Bu telefon numarası başka bir hesaba bağlı. Destek ile iletişime geçin.',
          { reasonCode: 'phone_identity_conflict' },
        );
      }
    }
    tx.set(
      ref,
      {
        phoneKey: key,
        uid: args.uid,
        phoneLast4: phone.slice(-4),
        roles: args.roles ?? ['customer'],
        status: 'active',
        ...(args.proven ? { proven: true, provenAt: FieldValue.serverTimestamp() } : {}),
        updatedAt: FieldValue.serverTimestamp(),
        claimedAt: snap.exists ? snap.data()?.claimedAt ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });
  return { ok: true, claimId: key };
}

export async function releasePhoneIdentityClaim(uid: string, phoneE164: string): Promise<void> {
  const phone = normalizePhoneE164(phoneE164);
  if (!phone) return;
  const key = phoneIdentityKey(phone);
  const ref = db().collection('phone_identity_claims').doc(key);
  await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    if (text(snap.data()?.uid) !== uid) return;
    tx.set(
      ref,
      {
        status: 'released',
        releasedAt: FieldValue.serverTimestamp(),
        uid: FieldValue.delete(),
      },
      { merge: true },
    );
  });
}

export async function auditLegacyPhoneDuplicates(): Promise<{
  duplicateGroups: { phoneKey: string; uids: string[] }[];
  totalClaims: number;
}> {
  const snap = await db().collection('phone_identity_claims').where('status', '==', 'active').limit(500).get();
  const byPhone = new Map<string, string[]>();
  for (const doc of snap.docs) {
    const uid = text(doc.data().uid);
    if (!uid) continue;
    const arr = byPhone.get(doc.id) ?? [];
    arr.push(uid);
    byPhone.set(doc.id, arr);
  }
  const duplicateGroups = [...byPhone.entries()]
    .filter(([, uids]) => uids.length > 1)
    .map(([phoneKey, uids]) => ({ phoneKey, uids }));
  return { duplicateGroups, totalClaims: snap.size };
}

export async function claimVerifiedPhoneHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'claimVerifiedPhone');
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');

  await assertUserRateLimit({
    subjectId: uid,
    action: 'claimVerifiedPhone',
    ...RATE_LIMITS.claimVerifiedPhone,
  });
  // This call carries no SMS proof, so it never ties a number to an account:
  // it used to, and the guest sign-in then let the number's real holder into
  // whoever had typed it first. A number is tied only by verifyPhoneOtp. What
  // is left is a refresh of a claim this account already holds.
  const phone = normalizePhoneE164(text(request.data?.phoneE164) || request.auth?.token?.phone_number);
  const key = phone ? phoneIdentityKey(phone) : '';
  const held = key ? await db().collection('phone_identity_claims').doc(key).get() : null;
  if (!phone || !held?.exists || text(held.data()?.uid) !== uid) {
    throw new HttpsError('failed-precondition', 'Telefon numarası SMS koduyla doğrulanınca hesabınıza bağlanır.', {
      reasonCode: 'phone_proof_required',
    });
  }
  return { ok: true as const, claimId: key };
}

export async function auditPhoneIdentityConflictsHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  return auditLegacyPhoneDuplicates();
}

export const claimVerifiedPhone = onCall({ region: 'us-central1' }, claimVerifiedPhoneHandler);
export const auditPhoneIdentityConflicts = onCall({ region: 'us-central1' }, auditPhoneIdentityConflictsHandler);
