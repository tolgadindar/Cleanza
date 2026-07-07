import { CallableRequest, onCall } from 'firebase-functions/v2/https';
import { assertPanelAdmin } from './panel_admin_auth';
import { seedCleanzaTestAccounts, verifyCleanzaTestAccounts } from './seed_test_accounts_core';

async function handleSeedTestAccounts(request: CallableRequest) {
  await assertPanelAdmin(request);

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
  await assertPanelAdmin(request);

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
