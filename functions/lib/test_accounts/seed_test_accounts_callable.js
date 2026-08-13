"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkTestAccountsHealth = exports.verifyTestAccounts = exports.checkSimpleTestAccountsHealth = exports.seedTestAccounts = exports.seedSimpleTestAccounts = void 0;
const https_1 = require("firebase-functions/v2/https");
const panel_admin_auth_1 = require("./panel_admin_auth");
const admin_sdk_1 = require("./admin_sdk");
const seed_test_accounts_core_1 = require("./seed_test_accounts_core");
const SUPER_TEST_EMAIL = 'cleanza.supertest@cleanza.com.tr';
function parseTruthy(value) {
    if (value === true || value === 1)
        return true;
    if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        return normalized === 'true' || normalized === '1';
    }
    return false;
}
async function assertSeedAuthorized(request) {
    try {
        await (0, panel_admin_auth_1.assertPanelAdmin)(request);
        return;
    }
    catch (error) {
        if (!(error instanceof https_1.HttpsError) || error.code !== 'permission-denied') {
            throw error;
        }
    }
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const email = String(request.auth?.token?.email ?? '')
        .trim()
        .toLowerCase();
    if (email !== SUPER_TEST_EMAIL) {
        throw new https_1.HttpsError('permission-denied', 'Bu işlemi yapma yetkiniz yok.');
    }
    const snap = await (0, admin_sdk_1.adminFirestore)().collection('users').doc(uid).get();
    const data = (snap.data() ?? {});
    if (parseTruthy(data.isSuperTestAccount) || parseTruthy(data.isTestAccount)) {
        return;
    }
    throw new https_1.HttpsError('permission-denied', 'Bu işlemi yapma yetkiniz yok.');
}
async function handleSeedTestAccounts(request) {
    await assertSeedAuthorized(request);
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
    await assertSeedAuthorized(request);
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
