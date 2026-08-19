/**
 * Phase 20 P1 — Saved customer addresses with server-enforced limits.
 */
import { randomUUID } from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { text } from '../identity/phone_verification_core';

const db = () => adminFirestore();

export const DEFAULT_INDIVIDUAL_ADDRESS_LIMIT = 10;
export const DEFAULT_CORPORATE_ADDRESS_LIMIT = 25;

function addressesCol(uid: string) {
  return db().collection('customer_saved_addresses').doc(uid).collection('addresses');
}

export function normalizeAddressKey(input: Record<string, unknown>): string {
  // Duplicate detection must key off the actual address text (fullAddress),
  // not `street` — the client never populates that field, so keying on it
  // collapsed every address in the same city/district/neighborhood onto the
  // same key and falsely rejected genuinely different addresses as
  // already-exists (e.g. home + workplace in the same mahalle).
  const parts = [
    text(input.city).toLowerCase(),
    text(input.district).toLowerCase(),
    text(input.neighborhood).toLowerCase(),
    text(input.fullAddress ?? input.line1).toLowerCase(),
    text(input.buildingNo).toLowerCase(),
  ];
  return parts.join('|');
}

async function resolveAddressLimit(uid: string): Promise<number> {
  const userSnap = await db().collection('users').doc(uid).get();
  const user = userSnap.data() ?? {};
  const configSnap = await db().collection('platform_config').doc('customer_addresses').get();
  const config = configSnap.data() ?? {};
  const isCorporate =
    user.customerType === 'corporate' ||
    user.isCorporateCustomer === true ||
    user.accountType === 'corporate';
  if (isCorporate) {
    return Number(config.corporateLimit ?? DEFAULT_CORPORATE_ADDRESS_LIMIT);
  }
  return Number(config.individualLimit ?? DEFAULT_INDIVIDUAL_ADDRESS_LIMIT);
}

async function countActiveAddresses(uid: string): Promise<number> {
  const snap = await addressesCol(uid).where('status', '==', 'active').get();
  return snap.size;
}

export async function listCustomerSavedAddressesHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const snap = await addressesCol(uid).orderBy('updatedAt', 'desc').limit(50).get();
  const limit = await resolveAddressLimit(uid);
  const activeCount = snap.docs.filter((d) => d.data().status === 'active').length;
  const addresses = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return {
    ok: true,
    addresses,
    activeCount,
    limit,
    remaining: Math.max(0, limit - activeCount),
  };
}

export async function upsertCustomerSavedAddressHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const input = request.data?.address;
  if (!input || typeof input !== 'object') {
    throw new HttpsError('invalid-argument', 'Adres bilgisi gerekli.');
  }
  const addr = input as Record<string, unknown>;
  const city = text(addr.city);
  const district = text(addr.district);
  const fullAddress = text(addr.fullAddress ?? addr.line1);
  if (city.length < 2 || district.length < 2 || fullAddress.length < 8) {
    throw new HttpsError('invalid-argument', 'Adres bilgileri eksik.');
  }

  const addressId = text(request.data?.addressId) || addressesCol(uid).doc().id;
  const ref = addressesCol(uid).doc(addressId);
  const normKey = normalizeAddressKey(addr);

  const limit = await resolveAddressLimit(uid);
  await db().runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    const activeSnap = await tx.get(addressesCol(uid).where('status', '==', 'active'));
    const activeDocs = activeSnap.docs.filter((d) => d.id !== addressId);
    const duplicate = activeDocs.find((d) => text(d.data().normalizedKey) === normKey);
    if (duplicate) {
      throw new HttpsError('already-exists', 'Bu adres zaten kayıtlı.');
    }
    const isNewActive = !existing.exists || existing.data()?.status !== 'active';
    if (isNewActive && activeDocs.length >= limit) {
      throw new HttpsError(
        'resource-exhausted',
        `En fazla ${limit} aktif adres kaydedebilirsiniz. Eski adresleri arşivleyin.`,
        { reasonCode: 'address_limit_reached', limit },
      );
    }
    tx.set(
      ref,
      {
        addressId,
        customerId: uid,
        label: text(addr.label) || 'Adres',
        city,
        district,
        neighborhood: text(addr.neighborhood) || district,
        street: text(addr.street),
        buildingNo: text(addr.buildingNo),
        fullAddress,
        normalizedKey: normKey,
        status: text(addr.status) === 'archived' ? 'archived' : 'active',
        updatedAt: FieldValue.serverTimestamp(),
        createdAt: existing.exists ? existing.data()?.createdAt ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
        correlationId: `addr_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
      },
      { merge: true },
    );
  });
  const activeCount = await countActiveAddresses(uid);
  return { ok: true, addressId, activeCount, limit, remaining: Math.max(0, limit - activeCount) };
}

export async function archiveCustomerSavedAddressHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const addressId = text(request.data?.addressId);
  if (!addressId) throw new HttpsError('invalid-argument', 'Adres kimliği gerekli.');
  const ref = addressesCol(uid).doc(addressId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Adres bulunamadı.');
  await ref.set({ status: 'archived', archivedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  const limit = await resolveAddressLimit(uid);
  const activeCount = await countActiveAddresses(uid);
  return { ok: true, activeCount, limit, remaining: Math.max(0, limit - activeCount) };
}

export const listCustomerSavedAddresses = onCall({ region: 'us-central1' }, listCustomerSavedAddressesHandler);
export const upsertCustomerSavedAddress = onCall({ region: 'us-central1' }, upsertCustomerSavedAddressHandler);
export const archiveCustomerSavedAddress = onCall({ region: 'us-central1' }, archiveCustomerSavedAddressHandler);
