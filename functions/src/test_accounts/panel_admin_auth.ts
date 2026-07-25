import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError } from 'firebase-functions/v2/https';
import { adminFirestore } from './admin_sdk';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';

const db = () => adminFirestore();

export const SUPER_ADMIN_UID = 'dXtNiK0DTmVuFN5A7ORRJfNrJtd2';
export const SUPER_ADMIN_EMAIL = 'cleanza.app@gmail.com';
export const PROTECTED_SUPER_ADMIN_UID = '43Dzs7UYFZSdFgLlXuq2n7CM39k1';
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
  const role = String(data.role ?? data.roleTemplate ?? '').trim().toLowerCase();
  const active = parseTruthyFlag(data.isActive) || parseTruthyFlag(data.active)
    || String(data.employmentStatus ?? data.status ?? '').toLowerCase() === 'active';
  return (role === 'admin' || role === 'owner' || role === 'super_admin') && active;
}

/** CRM / admin callable gate — prefers granular staff permissions, keeps legacy fallbacks. */
export async function assertPanelAdmin(request: CallableRequest): Promise<void> {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli');

  try {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'crm.access');
    return;
  } catch (error) {
    if (error instanceof HttpsError && error.code !== 'permission-denied') throw error;
  }

  const email = (request.auth?.token?.email as string | undefined)?.toLowerCase();

  if (uid === PROTECTED_SUPER_ADMIN_UID) return;

  const adminDoc = await db().collection('admins').doc(uid).get();
  if (adminDoc.exists && isActiveAdminOrOwnerDoc(adminDoc.data() as Record<string, unknown>)) {
    return;
  }

  const staffDoc = await db().collection('staff').doc(uid).get();
  if (staffDoc.exists && isActiveAdminOrOwnerDoc(staffDoc.data() as Record<string, unknown>)) {
    return;
  }

  if (email) {
    const whitelistDoc = await db().collection('admin_whitelist').doc(email).get();
    if (whitelistDoc.exists && isActiveAdminOrOwnerDoc(
      whitelistDoc.data() as Record<string, unknown>,
    )) {
      return;
    }
  }

  throw new HttpsError('permission-denied', 'Bu işlemi yapma yetkiniz yok.');
}
