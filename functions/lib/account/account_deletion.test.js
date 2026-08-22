"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const https_1 = require("firebase-functions/v2/https");
const staff_permissions_1 = require("../admin/staff_permissions");
const account_deletion_1 = require("./account_deletion");
(0, node_test_1.default)('account deletion requires an authenticated user', () => {
    strict_1.default.throws(() => (0, account_deletion_1.validateAccountDeletionRequest)({
        uid: '',
        authTime: 1000,
        nowSeconds: 1001,
    }), (error) => error instanceof https_1.HttpsError && error.code === 'unauthenticated');
});
(0, node_test_1.default)('account deletion rejects stale authentication', () => {
    strict_1.default.throws(() => (0, account_deletion_1.validateAccountDeletionRequest)({
        uid: 'customer-1',
        authTime: 1000,
        nowSeconds: 1601,
    }), (error) => error instanceof https_1.HttpsError && error.code === 'failed-precondition');
});
(0, node_test_1.default)('protected super admin cannot be deleted through the public flow', () => {
    strict_1.default.throws(() => (0, account_deletion_1.validateAccountDeletionRequest)({
        uid: staff_permissions_1.PROTECTED_SUPER_ADMIN_UID,
        authTime: 1000,
        nowSeconds: 1001,
    }), (error) => error instanceof https_1.HttpsError && error.code === 'failed-precondition');
});
(0, node_test_1.default)('recently authenticated normal account is eligible', () => {
    strict_1.default.doesNotThrow(() => (0, account_deletion_1.validateAccountDeletionRequest)({
        uid: 'customer-1',
        authTime: 1000,
        nowSeconds: 1599,
    }));
    strict_1.default.equal(account_deletion_1.ACCOUNT_DELETION_PROCESSING_DAYS, 30);
});
