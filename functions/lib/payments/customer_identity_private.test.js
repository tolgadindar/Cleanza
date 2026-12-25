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
const provider_finance_private_1 = require("./provider_finance_private");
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
(0, node_test_1.describe)('identity number sent to iyzico', () => {
    (0, node_test_1.it)('a product order with no identity number goes to checkout as an undeclared final consumer', () => {
        strict_1.default.equal((0, customer_identity_private_1.checkoutIdentityNumber)('', true), '11111111111');
        strict_1.default.equal((0, customer_identity_private_1.checkoutIdentityNumber)('  ', true), customer_identity_private_1.UNDECLARED_BUYER_IDENTITY);
    });
    (0, node_test_1.it)('a service payment with no identity number is still refused', () => {
        strict_1.default.equal((0, customer_identity_private_1.checkoutIdentityNumber)('', false), '');
    });
    (0, node_test_1.it)('a real identity number is always used as it is', () => {
        strict_1.default.equal((0, customer_identity_private_1.checkoutIdentityNumber)(' 10000000146 ', true), '10000000146');
        strict_1.default.equal((0, customer_identity_private_1.checkoutIdentityNumber)('10000000146', false), '10000000146');
    });
    (0, node_test_1.it)('the placeholder is not a valid identity number, so nobody can store it as one', () => {
        strict_1.default.equal((0, provider_finance_private_1.isValidTurkishIdentityNumber)(customer_identity_private_1.UNDECLARED_BUYER_IDENTITY), false);
    });
    (0, node_test_1.it)('only the product branch of job checkout uses it; change orders do not', () => {
        strict_1.default.match(src('iyzico_checkout.ts'), /checkoutIdentityNumber\(\s*await readCustomerIdentityNumber\(uid, user[^)]*\),\s*productOrder,?\s*\)/);
        // An empty answer (a service job without a number) still stops at the same KYC error.
        strict_1.default.match(src('iyzico_checkout.ts'), /required\(\s*\{\s*identityNumber: checkoutIdentityNumber\(/);
        strict_1.default.match(src('iyzico_checkout.ts'), /const productOrder = isProductInstallJob\(job\)/);
        strict_1.default.doesNotMatch(src('change_order_checkout.ts'), /checkoutIdentityNumber|UNDECLARED_BUYER/);
        // The placeholder is written nowhere: only the checkout request carries it.
        strict_1.default.doesNotMatch(src('customer_payment_identity.ts'), /UNDECLARED_BUYER|checkoutIdentityNumber/);
    });
});
