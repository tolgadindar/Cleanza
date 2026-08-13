"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'payments', 'iyzico_reversal.ts'), 'utf8');
(0, node_test_1.describe)('P0: a real (non-test) refund/cancellation must not be rejected by the sandbox-only finance isolation check', () => {
    (0, node_test_1.it)('branches on payment.isTestData between the strict sandbox check and the live ownership check', () => {
        strict_1.default.match(src, /if \(payment\.isTestData === true\) \{\s*assertPrivateFinanceIsolation/);
        strict_1.default.match(src, /\} else \{\s*assertLiveFinanceOwnership\(finance\.data\(\) \?\? \{\}, providerId\)/);
    });
});
