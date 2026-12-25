/**
 * CRM "Yarım kalan kayıt": Firebase Auth accounts that have no `users/{uid}`
 * profile. Read-only — computed on request from Auth, `users` and `staff`, so
 * old and new cases show up alike. Never writes or invents a profile.
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { adminAuth, adminFirestore } from '../test_accounts/admin_sdk';
import { assertStaffPermission, loadStaffContext } from './staff_permissions';

export interface AuthAccountFacts {
  uid: string;
  email?: string;
  phoneNumber?: string;
  displayName?: string;
  disabled?: boolean;
  providerIds: string[];
  createdAtMs: number;
  lastSignInMs: number;
}

export interface IncompleteSignup {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  provider: string;
  createdAtMs: number;
  lastSignInMs: number;
  likelyTestRobot: boolean;
}

const INTERNAL_EMAIL_DOMAINS = ['cleanza.com.tr', 'cleanza.com', 'cleanza.test', 'cleanza.local', 'example.com'];

export function isInternalOrTestEmail(email: string): boolean {
  const domain = email.trim().toLowerCase().split('@')[1] ?? '';
  if (!domain) return false;
  return INTERNAL_EMAIL_DOMAINS.includes(domain) || domain.endsWith('.test');
}

const ROBOT_EMAIL = /^[a-z]+(\.[a-z]+)?\.?\d{5}@gmail\.com$/i;
const ROBOT_SESSION_MS = 10 * 60 * 1000;

/**
 * Google Play's automated review devices sign in with throwaway
 * `name.surname.12345@gmail.com` accounts, once, and never come back. All
 * three signs must hold; such rows stay in the list, only marked.
 */
export function isLikelyTestRobot(account: AuthAccountFacts): boolean {
  return (
    !account.phoneNumber &&
    account.providerIds.includes('google.com') &&
    ROBOT_EMAIL.test(account.email ?? '') &&
    account.lastSignInMs - account.createdAtMs < ROBOT_SESSION_MS
  );
}

/** A sign-up that is still running has no profile yet; give it time. */
const SETTLE_MS = 10 * 60 * 1000;

export function buildIncompleteSignups(
  accounts: AuthAccountFacts[],
  profileUids: Set<string>,
  staffUids: Set<string>,
  nowMs: number,
): IncompleteSignup[] {
  return accounts
    .filter((a) => !profileUids.has(a.uid) && !staffUids.has(a.uid))
    .filter((a) => !a.disabled && Boolean(a.email || a.phoneNumber))
    .filter((a) => !isInternalOrTestEmail(a.email ?? ''))
    .filter((a) => nowMs - a.createdAtMs >= SETTLE_MS)
    .map((a) => ({
      uid: a.uid,
      displayName: a.displayName ?? '',
      email: a.email ?? '',
      phone: a.phoneNumber ?? '',
      provider: a.providerIds[0] ?? 'phone',
      createdAtMs: a.createdAtMs,
      lastSignInMs: a.lastSignInMs,
      likelyTestRobot: isLikelyTestRobot(a),
    }))
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

async function loadAuthAccounts(): Promise<AuthAccountFacts[]> {
  const accounts: AuthAccountFacts[] = [];
  let pageToken: string | undefined;
  do {
    const page = await adminAuth().listUsers(1000, pageToken);
    for (const user of page.users) {
      accounts.push({
        uid: user.uid,
        email: user.email,
        phoneNumber: user.phoneNumber,
        displayName: user.displayName,
        disabled: user.disabled,
        providerIds: user.providerData.map((p) => p.providerId),
        createdAtMs: Date.parse(user.metadata.creationTime ?? '') || 0,
        lastSignInMs: Date.parse(user.metadata.lastSignInTime ?? '') || 0,
      });
    }
    pageToken = page.pageToken;
  } while (pageToken);
  return accounts;
}

export async function listIncompleteSignupsHandler(request: CallableRequest) {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  assertStaffPermission(await loadStaffContext(request), 'customers.read');

  const db = adminFirestore();
  const [accounts, users, staff] = await Promise.all([
    loadAuthAccounts(),
    db.collection('users').select().get(),
    db.collection('staff').select().get(),
  ]);
  const signups = buildIncompleteSignups(
    accounts,
    new Set(users.docs.map((d) => d.id)),
    new Set(staff.docs.map((d) => d.id)),
    Date.now(),
  );
  return { ok: true, signups };
}

export const listIncompleteSignups = onCall({ enforceAppCheck: true }, listIncompleteSignupsHandler);
