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

export async function claimVerifiedPhoneIdentity(args: {
  uid: string;
  phoneE164: string;
  roles?: string[];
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
  const phoneE164 = text(request.data?.phoneE164) || normalizePhoneE164(request.auth?.token?.phone_number);
  const roles = Array.isArray(request.data?.roles)
    ? (request.data.roles as unknown[]).map((r) => text(r)).filter(Boolean)
    : undefined;
  return claimVerifiedPhoneIdentity({ uid, phoneE164: phoneE164!, roles });
}

export async function auditPhoneIdentityConflictsHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  return auditLegacyPhoneDuplicates();
}

export const claimVerifiedPhone = onCall({ region: 'us-central1' }, claimVerifiedPhoneHandler);
export const auditPhoneIdentityConflicts = onCall({ region: 'us-central1' }, auditPhoneIdentityConflictsHandler);
