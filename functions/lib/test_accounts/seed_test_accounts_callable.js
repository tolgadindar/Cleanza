"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkTestAccountsHealth = exports.verifyTestAccounts = exports.checkSimpleTestAccountsHealth = exports.seedTestAccounts = exports.seedSimpleTestAccounts = void 0;
const https_1 = require("firebase-functions/v2/https");
const panel_admin_auth_1 = require("./panel_admin_auth");
const seed_test_accounts_core_1 = require("./seed_test_accounts_core");
async function handleSeedTestAccounts(request) {
    await (0, panel_admin_auth_1.assertPanelAdmin)(request);
    const results = await (0, seed_test_accounts_core_1.seedCleanzaTestAccounts)();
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
async function handleCheckTestAccountsHealth(request) {
    await (0, panel_admin_auth_1.assertPanelAdmin)(request);
    const results = await (0, seed_test_accounts_core_1.verifyCleanzaTestAccounts)();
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
exports.seedSimpleTestAccounts = (0, https_1.onCall)(handleSeedTestAccounts);
/** @deprecated Use seedSimpleTestAccounts */
exports.seedTestAccounts = (0, https_1.onCall)(handleSeedTestAccounts);
exports.checkSimpleTestAccountsHealth = (0, https_1.onCall)(handleCheckTestAccountsHealth);
/** @deprecated Use checkSimpleTestAccountsHealth */
exports.verifyTestAccounts = (0, https_1.onCall)(handleCheckTestAccountsHealth);
/** @deprecated Use checkSimpleTestAccountsHealth */
exports.checkTestAccountsHealth = (0, https_1.onCall)(handleCheckTestAccountsHealth);
