"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const staff_permissions_1 = require("../admin/staff_permissions");
const purge_test_accounts_1 = require("./purge_test_accounts");
const base = {
    uid: 'u1',
    user: { isTestAccount: true },
    callerUid: 'caller',
    hasStaffDoc: false,
    hasRealActivity: false,
};
(0, node_test_1.describe)('evaluateTestAccountPurge', () => {
    (0, node_test_1.it)('accepts accounts that carry a server-written test marker', () => {
        strict_1.default.equal((0, purge_test_accounts_1.evaluateTestAccountPurge)(base).eligible, true);
        strict_1.default.equal((0, purge_test_accounts_1.evaluateTestAccountPurge)({ ...base, user: { isTestData: true } }).eligible, true);
    });
    (0, node_test_1.it)('never accepts an account without a test marker', () => {
        strict_1.default.equal((0, purge_test_accounts_1.evaluateTestAccountPurge)({ ...base, user: { isProvider: true } }).eligible, false);
        strict_1.default.equal((0, purge_test_accounts_1.evaluateTestAccountPurge)({ ...base, user: { isTestAccount: false, isTestData: false } }).eligible, false);
    });
    (0, node_test_1.it)('protects the owner, the caller, staff, team members and real activity', () => {
        strict_1.default.equal((0, purge_test_accounts_1.evaluateTestAccountPurge)({ ...base, uid: staff_permissions_1.PROTECTED_SUPER_ADMIN_UID }).eligible, false);
        strict_1.default.equal((0, purge_test_accounts_1.evaluateTestAccountPurge)({ ...base, uid: 'caller' }).eligible, false);
        strict_1.default.equal((0, purge_test_accounts_1.evaluateTestAccountPurge)({ ...base, hasStaffDoc: true }).eligible, false);
        strict_1.default.equal((0, purge_test_accounts_1.evaluateTestAccountPurge)({ ...base, user: { isTestAccount: true, isCleanzaInternalTeam: true } }).eligible, false);
        strict_1.default.equal((0, purge_test_accounts_1.evaluateTestAccountPurge)({ ...base, hasRealActivity: true }).eligible, false);
    });
});
