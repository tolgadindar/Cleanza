"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const customer_identity_private_1 = require("./customer_identity_private");
const src = (name) => (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'payments', name), 'utf8');
(0, node_test_1.describe)('customer identity private storage', () => {
    (0, node_test_1.it)('flags presence without exposing the number', () => {
        strict_1.default.equal((0, customer_identity_private_1.hasCustomerIdentityFlag)({ hasPaymentIdentity: true }), true);
        strict_1.default.equal((0, customer_identity_private_1.hasCustomerIdentityFlag)({ identityNumber: '10000000146' }), true);
        strict_1.default.equal((0, customer_identity_private_1.hasCustomerIdentityFlag)({}), false);
    });
    (0, node_test_1.it)('uses a collection that firestore.rules never matches (server-only)', () => {
        const rules = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'firestore.rules'), 'utf8');
        strict_1.default.equal(customer_identity_private_1.CUSTOMER_PAYMENT_PRIVATE, 'customerPaymentPrivate');
        strict_1.default.equal(rules.includes('customerPaymentPrivate'), false);
    });
    (0, node_test_1.it)('no payment code reads the number straight off the user document any more', () => {
        for (const file of ['iyzico_checkout.ts', 'change_order_checkout.ts']) {
            strict_1.default.doesNotMatch(src(file), /required\(user, 'identityNumber'/, file);
        }
        strict_1.default.doesNotMatch(src('customer_payment_identity.ts'), /patch = \{[^}]*identityNumber/s);
    });
});
