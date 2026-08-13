"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const customer_support_case_1 = require("./customer_support_case");
(0, node_test_1.describe)('customer support case contract', () => {
    (0, node_test_1.it)('rejects unauthenticated submit', async () => {
        await strict_1.default.rejects(() => (0, customer_support_case_1.submitCustomerSupportCaseHandler)({
            auth: undefined,
            data: { subject: 'Test', description: 'Açıklama yeterince uzun' },
        }), /giriş gerekli/i);
    });
    (0, node_test_1.it)('rejects short description', async () => {
        await strict_1.default.rejects(() => (0, customer_support_case_1.submitCustomerSupportCaseHandler)({
            auth: { uid: 'cust-1' },
            data: { subject: 'Konu', description: 'kısa' },
        }), /en az 10 karakter/i);
    });
});
