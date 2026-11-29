"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const provider_finance_nurture_1 = require("./provider_finance_nurture");
(0, node_test_1.default)('isProviderApproved recognizes the canonical boolean flag', () => {
    strict_1.default.equal((0, provider_finance_nurture_1.isProviderApproved)({ isProviderApproved: true }), true);
});
(0, node_test_1.default)('isProviderApproved recognizes the canonical status string', () => {
    strict_1.default.equal((0, provider_finance_nurture_1.isProviderApproved)({ providerStatus: 'approved' }), true);
});
(0, node_test_1.default)('isProviderApproved rejects pending/rejected/suspended providers', () => {
    strict_1.default.equal((0, provider_finance_nurture_1.isProviderApproved)({ providerStatus: 'pending_review' }), false);
    strict_1.default.equal((0, provider_finance_nurture_1.isProviderApproved)({ providerStatus: 'rejected' }), false);
    strict_1.default.equal((0, provider_finance_nurture_1.isProviderApproved)({}), false);
});
