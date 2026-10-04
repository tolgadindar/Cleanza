import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { isValidTurkishIdentityNumber } from './provider_finance_private';
import { readCustomerIdentityNumber, storeCustomerIdentityNumber } from './customer_identity_private';

const db = () => admin.firestore();

function requireAuth(request: CallableRequest<unknown>): string {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  return request.auth.uid;
}

/**
 * Self-service counterpart to admin/admin_operations.ts's
 * correctCustomerIdentity — that one is an admin-only stopgap for a KYC
 * screen that never existed on the customer side. Writes the same
 * users/{uid} fields iyzico_checkout.ts's required() reads (fullName,
 * identityNumber, verifiedAddress, city), scoped to the caller's own
 * document only.
 */
export async function setMyPaymentIdentityHandler(
  request: CallableRequest<Record<string, unknown>>,
) {
  const uid = requireAuth(request);
  const input = request.data ?? {};

  const ref = db().collection('users').doc(uid);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Hesap bulunamadı.');
  const existing = snap.data() ?? {};

  // The client only asks for what is still missing, so every field falls back
  // to what is already on the account.
  const pick = (key: string, existingValue: unknown, message: string): string => {
    const provided = String(input[key] ?? '').trim();
    if (provided) return provided;
    const current = String(existingValue ?? '').trim();
    if (!current) throw new HttpsError('invalid-argument', message);
    return current;
  };
  const existingParts = String(existing.fullName ?? '').trim().split(/\s+/).filter(Boolean);
  const existingLast = existingParts.length > 1 ? existingParts[existingParts.length - 1] : '';
  const existingFirst = existingParts.length > 1 ? existingParts.slice(0, -1).join(' ') : '';
  const firstName = pick('firstName', existing.firstName ?? existingFirst, 'Ad zorunludur.');
  const lastName = pick('lastName', existing.lastName ?? existingLast, 'Soyad zorunludur.');
  const identityNumber = pick(
    'identityNumber',
    await readCustomerIdentityNumber(uid, existing),
    'TC Kimlik No zorunludur.',
  );
  const verifiedAddress = pick('verifiedAddress', existing.verifiedAddress, 'Fatura adresi zorunludur.');
  const city = pick('city', existing.city, 'Şehir zorunludur.');

  if (!/^\d{11}$/.test(identityNumber)) {
    throw new HttpsError(
      'invalid-argument',
      'TC Kimlik No 11 haneli olmalıdır.',
    );
  }
  if (existing.isTestData !== true && !isValidTurkishIdentityNumber(identityNumber)) {
    throw new HttpsError(
      'invalid-argument',
      'TC Kimlik No geçersiz. Lütfen kimliğinizdeki numarayı kontrol edin.',
    );
  }
  if (verifiedAddress.length < 10) {
    throw new HttpsError(
      'invalid-argument',
      'Fatura adresi çok kısa görünüyor, lütfen tam adres girin.',
    );
  }

  const fullName = `${firstName} ${lastName}`.trim();
  const patch = {
    firstName,
    lastName,
    fullName,
    verifiedAddress,
    city,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  await ref.set(patch, { merge: true });

  await db()
    .collection('adminAuditEvents')
    .add({
      actorUid: uid,
      action: 'customer_self_identity_update',
      targetType: 'customer',
      targetId: uid,
      reason: 'Müşteri ödeme kimlik bilgilerini kendi ekranından girdi.',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    })
    .catch((error) => {
      console.error('CUSTOMER_SELF_IDENTITY_AUDIT_FAILED', { uid, error });
    });

  return { ok: true };
}

export const setMyPaymentIdentity = onCall(
  { enforceAppCheck: true },
  setMyPaymentIdentityHandler,
);
