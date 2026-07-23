"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const node_fs_1 = require("node:fs");
const https_1 = require("firebase-functions/v2/https");
const admin_control_center_1 = require("./admin_control_center");
(0, node_test_1.default)('allowlisted projection removes private and unknown fields', () => {
    const result = (0, admin_control_center_1.sanitizeAdminProjection)({ providerId: 'p', iban: 'secret', taxNumber: 'secret', subMerchantKey: 'secret', unknownFutureSecret: 'secret', status: 'ok' });
    strict_1.default.deepEqual(result, { providerId: 'p', status: 'ok' });
});
(0, node_test_1.default)('strict sandbox isolation accepts only matching non-production run', () => {
    strict_1.default.doesNotThrow(() => (0, admin_control_center_1.assertEnvironmentIsolation)({ isTestData: true, environment: 'sandbox', testRunId: 'run' }, 'sandbox', 'run'));
    strict_1.default.throws(() => (0, admin_control_center_1.assertEnvironmentIsolation)({ isTestData: true, environment: 'sandbox', testRunId: 'other' }, 'sandbox', 'run'), https_1.HttpsError);
    strict_1.default.throws(() => (0, admin_control_center_1.assertEnvironmentIsolation)({ isTestData: false, environment: 'live' }, 'sandbox', 'run'), https_1.HttpsError);
});
(0, node_test_1.default)('provider transitions permit review and deny arbitrary state', () => {
    strict_1.default.doesNotThrow(() => (0, admin_control_center_1.assertTransition)('provider', 'pending', 'approved', {}));
    strict_1.default.throws(() => (0, admin_control_center_1.assertTransition)('provider', 'pending', 'suspended', {}), https_1.HttpsError);
});
(0, node_test_1.default)('finance transitions preserve explicit accounting review states', () => {
    strict_1.default.doesNotThrow(() => (0, admin_control_center_1.assertTransition)('finance', 'pending_accounting_review', 'approved_for_invoice', {}));
    strict_1.default.doesNotThrow(() => (0, admin_control_center_1.assertTransition)('finance', 'pending_accounting_review', 'approved_for_expense_voucher', {}));
    strict_1.default.throws(() => (0, admin_control_center_1.assertTransition)('finance', 'rejected', 'approved_for_invoice', {}), https_1.HttpsError);
});
(0, node_test_1.default)('payment release is denied before canonical closure', () => {
    strict_1.default.throws(() => (0, admin_control_center_1.assertTransition)('payment', 'paid_held', 'provider_release_approved', { closureStatus: 'in_progress' }), https_1.HttpsError);
    strict_1.default.doesNotThrow(() => (0, admin_control_center_1.assertTransition)('payment', 'paid_held', 'provider_release_approved', { closureStatus: 'closed' }));
});
(0, node_test_1.default)('expense voucher issuance is ordered and duplicate-safe', () => {
    strict_1.default.doesNotThrow(() => (0, admin_control_center_1.assertTransition)('expense_voucher', 'approved', 'issued', {}));
    strict_1.default.throws(() => (0, admin_control_center_1.assertTransition)('expense_voucher', 'issued', 'issued', {}), https_1.HttpsError);
});
(0, node_test_1.default)('panel admin authorization cannot be forged with a client claim', () => {
    const source = (0, node_fs_1.readFileSync)('src/test_accounts/panel_admin_auth.ts', 'utf8');
    strict_1.default.doesNotMatch(source, /token\?\.admin\s*===\s*true/);
    strict_1.default.match(source, /collection\('admins'\)/);
    strict_1.default.match(source, /collection\('staff'\)/);
});
