import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './firebaseClient';
import { getIdTokenResult } from 'firebase/auth';

export type AdminAccessStatus = 'loading' | 'authorized' | 'unauthorized';

export type AdminAccessState = {
  status: AdminAccessStatus;
  uid: string | null;
  /** Same gate as dashboard: true when panel admin is authorized */
  canUseTestTools: boolean;
  authSource?: string | null;
};

function parseTruthyFlag(value: unknown): boolean {
  if (value === true) return true;
  if (value === 1) return true;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === '1';
  }
  return false;
}

function isActiveAdminDoc(data: Record<string, unknown> | undefined): boolean {
  if (!data) return false;
  const role = String(data.role ?? '').trim().toLowerCase();
  return (role === 'admin' || role === 'owner') && parseTruthyFlag(data.isActive);
}

async function resolveStaffTestToolsAccess(uid: string): Promise<boolean> {
  try {
    const staffDoc = await getDoc(doc(db, 'staff', uid));
    if (!staffDoc.exists()) return false;
    return isActiveAdminDoc(staffDoc.data() as Record<string, unknown>);
  } catch (error) {
    console.error('ADMIN_TEST_TOOLS staff check failed', error);
    return false;
  }
}

function authorizedState(
  uid: string,
  source: string,
): AdminAccessState {
  console.log('ADMIN_TEST_TOOLS_AUTH_CHECK_RESULT', {
    uid,
    status: 'authorized',
    authSource: source,
    canUseTestTools: true,
  });
  return {
    status: 'authorized',
    uid,
    canUseTestTools: true,
    authSource: source,
  };
}

export async function resolveAdminAccess(): Promise<AdminAccessState> {
  console.log('ADMIN_ROLE_CHECK_STARTED');
  console.log('ADMIN_TEST_TOOLS_AUTH_CHECK_STARTED');
  await auth.authStateReady();
  const user = auth.currentUser;

  if (!user) {
    console.log('ADMIN_ROLE_CHECK_FAILED reason=no_user');
    console.log('ADMIN_TEST_TOOLS_AUTH_CHECK_RESULT', {
      status: 'unauthorized',
      reason: 'no_user',
      canUseTestTools: false,
    });
    return { status: 'unauthorized', uid: null, canUseTestTools: false, authSource: null };
  }

  try {
    await user.getIdToken(true);
    console.log('AUTH_READY', { uid: user.uid });
  } catch (error) {
    console.warn('AUTH token refresh failed', error);
  }

  try {
    const adminDoc = await getDoc(doc(db, 'admins', user.uid));
    if (adminDoc.exists() && isActiveAdminDoc(adminDoc.data() as Record<string, unknown>)) {
      console.log('ADMIN_ROLE_CHECK_SUCCESS', { uid: user.uid, source: 'admins_doc' });
      return authorizedState(user.uid, 'admins_doc');
    }
  } catch (error) {
    console.error('ADMIN_ROLE_CHECK admins doc failed', error);
  }

  try {
    const staffDoc = await getDoc(doc(db, 'staff', user.uid));
    if (staffDoc.exists() && isActiveAdminDoc(staffDoc.data() as Record<string, unknown>)) {
      console.log('ADMIN_ROLE_CHECK_SUCCESS', { uid: user.uid, source: 'staff_doc' });
      return authorizedState(user.uid, 'staff_doc');
    }
  } catch (error) {
    console.error('ADMIN_ROLE_CHECK staff doc failed', error);
  }

  if (
    user.uid === 'dXtNiK0DTmVuFN5A7ORRJfNrJtd2' ||
    user.email === 'cleanza.app@gmail.com' ||
    user.email?.toLowerCase() === 'tolgaadindaar3535@gmail.com'
  ) {
    console.log('ADMIN_ROLE_CHECK_SUCCESS', { uid: user.uid, source: 'super_admin' });
    return authorizedState(user.uid, 'super_admin');
  }

  if (user.email) {
    try {
      const whitelistDoc = await getDoc(doc(db, 'admin_whitelist', user.email.toLowerCase()));
      if (whitelistDoc.exists()) {
        console.log('ADMIN_ROLE_CHECK_SUCCESS', { uid: user.uid, source: 'whitelist' });
        return authorizedState(user.uid, 'whitelist');
      }
    } catch (error) {
      console.error('ADMIN_ROLE_CHECK whitelist failed', error);
    }
  }

  try {
    const token = await getIdTokenResult(user, true);
    if (token.claims.admin === true) {
      console.log('ADMIN_ROLE_CHECK_SUCCESS', { uid: user.uid, source: 'claims' });
      return authorizedState(user.uid, 'claims');
    }
  } catch (error) {
    console.error('ADMIN_ROLE_CHECK claims failed', error);
  }

  console.log('ADMIN_ROLE_CHECK_FAILED', { uid: user.uid });
  console.log('ADMIN_TEST_TOOLS_AUTH_CHECK_RESULT', {
    uid: user.uid,
    status: 'unauthorized',
    canUseTestTools: false,
  });
  return { status: 'unauthorized', uid: user.uid, canUseTestTools: false, authSource: null };
}

export function canRunAdminDashboardQueries(access: AdminAccessState): boolean {
  return access.status === 'authorized' && Boolean(access.uid);
}

export function canShowTestToolsNav(_access: AdminAccessState): boolean {
  // Web P2: legacy web-admin test tools retired; Flutter CRM is canonical.
  return false;
}

export function logDashboardQuerySkipped(queryKey: unknown) {
  console.log('DASHBOARD_QUERY_SKIPPED_AUTH_NOT_READY', { queryKey });
}

export function logDashboardQueryStarted(queryKey: unknown, uid: string) {
  console.log('DASHBOARD_QUERY_STARTED', { queryKey, uid });
}
