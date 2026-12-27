import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { PRODUCT_PAGE_CALLABLE_REGIONS } from '../config/callable_regions';
import { isProviderProfile } from '../identity/provider_form_account';
import { looksLikeBusinessName, personNameProblem, REAL_NAME_MESSAGE, tidyName } from '../identity/person_name';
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
  // An usta buying a product keeps the name, address and city of the usta
  // profile: what is typed on the order form only fills what is missing.
  const keepProfile = input.forProductOrder === true && isProviderProfile(existing);
  const pick = (key: string, existingValue: unknown, message: string): string => {
    const provided = String(input[key] ?? '').trim();
    const current = String(existingValue ?? '').trim();
    if (keepProfile && current) return current;
    if (provided) return provided;
    if (!current) throw new HttpsError('invalid-argument', message);
    return current;
  };
  const existingParts = String(existing.fullName ?? '').trim().split(/\s+/).filter(Boolean);
  const existingLast = existingParts.length > 1 ? existingParts[existingParts.length - 1] : '';
  const existingFirst = existingParts.length > 1 ? existingParts.slice(0, -1).join(' ') : '';
  const firstName = tidyName(pick('firstName', existing.firstName ?? existingFirst, 'Ad zorunludur.'));
  const lastName = tidyName(pick('lastName', existing.lastName ?? existingLast, 'Soyad zorunludur.'));
  // Only a name typed now is checked; one already on file never blocks a payment.
  const nameChanged = firstName !== tidyName(String(existing.firstName ?? existingFirst).trim())
    || lastName !== tidyName(String(existing.lastName ?? existingLast).trim());
  if (nameChanged && existing.isTestData !== true && existing.isTestAccount !== true
    && !looksLikeBusinessName(`${firstName} ${lastName}`) && personNameProblem(`${firstName} ${lastName}`)) {
    throw new HttpsError('invalid-argument', REAL_NAME_MESSAGE);
  }
  // A product order is paid without a T.C. kimlik numarası (owner decision,
  // 2026-12-13). The flag only lets this save go through without one: nothing
  // is stored in its place, and a service payment still refuses at checkout.
  const identityOptional = input.forProductOrder === true;
  const knownIdentity = await readCustomerIdentityNumber(uid, existing);
  const identityNumber = identityOptional
    ? String(input.identityNumber ?? '').trim() || knownIdentity
    : pick('identityNumber', knownIdentity, 'TC Kimlik No zorunludur.');
  const hasIdentity = identityNumber !== '';
  const verifiedAddress = pick('verifiedAddress', existing.verifiedAddress, 'Fatura adresi zorunludur.');
  const city = pick('city', existing.city, 'Şehir zorunludur.');

  if (hasIdentity && !/^\d{11}$/.test(identityNumber)) {
    throw new HttpsError(
      'invalid-argument',
      'TC Kimlik No 11 haneli olmalıdır.',
    );
  }
  if (hasIdentity && existing.isTestData !== true && !isValidTurkishIdentityNumber(identityNumber)) {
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

  // iyzico needs an e-mail and an SMS-only buyer has none. It is saved on the
  // profile only (never as a sign-in e-mail) and never replaces an existing one.
  const email = String(input.email ?? '').trim().toLowerCase();
  const addEmail = email !== '' && !String(existing.email ?? '').trim();
  if (addEmail && !(email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))) {
    throw new HttpsError('invalid-argument', 'Geçerli bir e-posta adresi girin.');
  }

  const fullName = `${firstName} ${lastName}`.trim();
  const patch = {
    firstName,
    lastName,
    fullName,
    verifiedAddress,
    city,
    ...(addEmail ? { email } : {}),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  await ref.set(patch, { merge: true });
  // The number goes to the server-only collection, not onto the profile.
  if (hasIdentity) await storeCustomerIdentityNumber(uid, identityNumber);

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
  { region: PRODUCT_PAGE_CALLABLE_REGIONS, enforceAppCheck: true },
  setMyPaymentIdentityHandler,
);
