import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertPanelAdmin } from './panel_admin_auth';
import { adminFirestore } from './admin_sdk';
import { seedCleanzaTestAccounts, verifyCleanzaTestAccounts } from './seed_test_accounts_core';

const SUPER_TEST_EMAIL = 'cleanza.supertest@cleanza.com.tr';

function parseTruthy(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === '1';
  }
  return false;
}

async function assertSeedAuthorized(request: CallableRequest): Promise<void> {
  try {
    await assertPanelAdmin(request);
    return;
  } catch (error) {
    if (!(error instanceof HttpsError) || error.code !== 'permission-denied') {
      throw error;
    }
  }

  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli');

  const email = String(request.auth?.token?.email ?? '')
    .trim()
    .toLowerCase();
  if (email !== SUPER_TEST_EMAIL) {
    throw new HttpsError('permission-denied', 'Bu işlemi yapma yetkiniz yok.');
  }

  const snap = await adminFirestore().collection('users').doc(uid).get();
  const data = (snap.data() ?? {}) as Record<string, unknown>;
  if (parseTruthy(data.isSuperTestAccount) || parseTruthy(data.isTestAccount)) {
    return;
  }

  throw new HttpsError('permission-denied', 'Bu işlemi yapma yetkiniz yok.');
}

async function handleSeedTestAccounts(request: CallableRequest) {
  await assertSeedAuthorized(request);

  const results = await seedCleanzaTestAccounts();

  console.log('SIMPLE_TEST_SEED_CALLABLE_COMPLETED', {
    triggeredBy: request.auth?.uid,
    count: results.length,
  });

  return {
    success: true,
    count: results.length,
    accounts: results,
  };
}

async function handleCheckTestAccountsHealth(request: CallableRequest) {
  await assertSeedAuthorized(request);

  const results = await verifyCleanzaTestAccounts();

  console.log('SIMPLE_TEST_VERIFY_COMPLETED', {
    triggeredBy: request.auth?.uid,
    count: results.length,
  });

  return {
    success: true,
    count: results.length,
    accounts: results,
  };
}

export const seedSimpleTestAccounts = onCall(handleSeedTestAccounts);
/** @deprecated Use seedSimpleTestAccounts */
export const seedTestAccounts = onCall(handleSeedTestAccounts);

export const checkSimpleTestAccountsHealth = onCall(handleCheckTestAccountsHealth);
/** @deprecated Use checkSimpleTestAccountsHealth */
export const verifyTestAccounts = onCall(handleCheckTestAccountsHealth);
/** @deprecated Use checkSimpleTestAccountsHealth */
export const checkTestAccountsHealth = onCall(handleCheckTestAccountsHealth);
