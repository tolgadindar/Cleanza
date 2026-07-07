import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError } from 'firebase-functions/v2/https';
import { adminFirestore } from './admin_sdk';

const db = () => adminFirestore();

export const SUPER_ADMIN_UID = 'dXtNiK0DTmVuFN5A7ORRJfNrJtd2';
export const SUPER_ADMIN_EMAIL = 'cleanza.app@gmail.com';
export const PANEL_ADMIN_EMAILS = new Set([
  SUPER_ADMIN_EMAIL,
  'tolgaadindaar3535@gmail.com',
]);

export const SIMPLE_TEST_EMAILS = [
  'customer.test@cleanza.com.tr',
  'provider.test@cleanza.com.tr',
  'discovery.test@cleanza.com.tr',
] as const;

export type SimpleTestEmail = (typeof SIMPLE_TEST_EMAILS)[number];

export function isSimpleTestEmail(email: string): email is SimpleTestEmail {
  return (SIMPLE_TEST_EMAILS as readonly string[]).includes(email.trim().toLowerCase());
}

export function targetRoleForEmail(email: string): 'customer' | 'provider' | 'discovery' {
  const normalized = email.trim().toLowerCase();
  if (normalized === 'customer.test@cleanza.com.tr') return 'customer';
  if (normalized === 'discovery.test@cleanza.com.tr') return 'discovery';
  return 'provider';
}

function parseTruthyFlag(value: unknown): boolean {
  if (value === true) return true;
  if (value === 1) return true;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === '1';
  }
  return false;
}

function isActiveAdminOrOwnerDoc(data: Record<string, unknown> | undefined): boolean {
  if (!data) return false;
  const role = String(data.role ?? '').trim().toLowerCase();
  return (role === 'admin' || role === 'owner') && parseTruthyFlag(data.isActive);
}

/** Mirrors web-admin + CRM staff admin access. */
export async function assertPanelAdmin(request: CallableRequest): Promise<void> {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli');
  }

  const email = (request.auth?.token?.email as string | undefined)?.toLowerCase();

  const adminDoc = await db().collection('admins').doc(uid).get();
  if (adminDoc.exists && isActiveAdminOrOwnerDoc(adminDoc.data() as Record<string, unknown>)) {
    return;
  }

  const staffDoc = await db().collection('staff').doc(uid).get();
  if (staffDoc.exists && isActiveAdminOrOwnerDoc(staffDoc.data() as Record<string, unknown>)) {
    return;
  }

  if (uid === SUPER_ADMIN_UID || (email && PANEL_ADMIN_EMAILS.has(email))) {
    return;
  }

  if (email) {
    const whitelistDoc = await db().collection('admin_whitelist').doc(email).get();
    if (whitelistDoc.exists) {
      return;
    }
  }

  if (request.auth?.token?.admin === true) {
    return;
  }

  throw new HttpsError('permission-denied', 'Bu işlemi yapma yetkiniz yok.');
}
