/**
 * Customer T.C. kimlik numarası storage (2026-10-04).
 *
 * The number used to sit in plain text on `users/{uid}`, a document many staff
 * screens and projections read. It now lives in `customerPaymentPrivate/{uid}`,
 * which firestore.rules never matches (client access denied; Admin SDK only) -
 * the same pattern as `providerFinancePrivate`. `users/{uid}` only keeps the
 * non-sensitive flag `hasPaymentIdentity` so the app knows whether to ask.
 *
 * Existing customers are migrated lazily: the first time the number is read
 * (checkout), a legacy `users.identityNumber` is copied to the private doc and
 * removed from the user document.
 */
import * as admin from 'firebase-admin';

export const CUSTOMER_PAYMENT_PRIVATE = 'customerPaymentPrivate';

const db = () => admin.firestore();

/** Stores the number privately and clears any legacy copy on the user doc. */
export async function storeCustomerIdentityNumber(uid: string, identityNumber: string): Promise<void> {
  const now = admin.firestore.FieldValue.serverTimestamp();
  await db().collection(CUSTOMER_PAYMENT_PRIVATE).doc(uid).set(
    { customerId: uid, identityNumber, updatedAt: now },
    { merge: true },
  );
  await db().collection('users').doc(uid).set(
    {
      hasPaymentIdentity: true,
      identityNumber: admin.firestore.FieldValue.delete(),
      updatedAt: now,
    },
    { merge: true },
  );
}

/**
 * Returns the customer's identity number ('' when none), migrating a legacy
 * copy from the user document the first time it is seen.
 */
export async function readCustomerIdentityNumber(
  uid: string,
  userData: Record<string, unknown>,
): Promise<string> {
  const privateSnap = await db().collection(CUSTOMER_PAYMENT_PRIVATE).doc(uid).get();
  const stored = String(privateSnap.data()?.identityNumber ?? '').trim();
  if (stored) return stored;
  const legacy = String(userData.identityNumber ?? '').trim();
  if (legacy) {
    await storeCustomerIdentityNumber(uid, legacy);
    return legacy;
  }
  return '';
}

/**
 * What iyzico and the seller's invoice get for a product buyer who gave no
 * T.C. kimlik numarası (owner decision, 2026-12-13): the number used for an
 * undeclared final consumer. It is never stored as the buyer's identity.
 */
export const UNDECLARED_BUYER_IDENTITY = '11111111111';
export const UNDECLARED_BUYER_INVOICE_TEXT =
  `TCKN bildirilmedi (nihai tüketici, ${UNDECLARED_BUYER_IDENTITY})`;

/**
 * The buyer identity number a checkout sends to iyzico. Only a product order
 * may go without one; a service payment gets '' and is refused by the caller.
 */
export function checkoutIdentityNumber(stored: string, productOrder: boolean): string {
  const number = stored.trim();
  if (number) return number;
  return productOrder ? UNDECLARED_BUYER_IDENTITY : '';
}

/** Cheap presence check for UI/flags that must not return the number itself. */
export function hasCustomerIdentityFlag(userData: Record<string, unknown>): boolean {
  return userData.hasPaymentIdentity === true || String(userData.identityNumber ?? '').trim().length > 0;
}
