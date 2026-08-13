"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const root = (0, node_path_1.join)(__dirname, '..', '..');
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'payments', 'iyzico_checkout.ts'), 'utf8');
(0, node_test_1.describe)('P1: real iyzico checkout supports corporate jobs, not just individual customers', () => {
    (0, node_test_1.it)('a corporate job (organizationId set) is authorized via org finance membership, not job.customerId', () => {
        strict_1.default.match(src, /if \(organizationId\) \{/);
        strict_1.default.match(src, /resolveOrgMembership\(uid, organizationId/);
        strict_1.default.match(src, /membershipCanFinance\(membership\)/);
        strict_1.default.match(src, /\} else if \(String\(job\.customerId \?\? job\.userId \?\? ''\) !== uid\)/);
    });
    (0, node_test_1.it)('requires the corporate request to already be approved and not budget-blocked before checkout', () => {
        const body = src.slice(src.indexOf('if (organizationId) {'), src.indexOf('if (String(offer.jobId'));
        strict_1.default.match(body, /job\.approvalStatus[\s\S]*!== 'approved'/);
        strict_1.default.match(body, /job\.budgetBlocked === true/);
    });
    (0, node_test_1.it)('re-validates the real offer price against budget policy BEFORE initiating checkout (money cannot be un-captured after the fact)', () => {
        strict_1.default.match(src, /assertCorporateCheckoutBudgetOk\(\{ jobId, job, finalAmount: pricing\.customerTotal \}\)/);
        const helper = src.slice(src.indexOf('async function assertCorporateCheckoutBudgetOk'), src.indexOf('export async function createIyzicoCheckoutSessionHandler'));
        strict_1.default.match(helper, /PER_REQUEST_BUDGET_EXCEEDED/);
        strict_1.default.match(helper, /assertCumulativeBudget\(\{/);
        strict_1.default.match(helper, /excludeReservationId: reservationId/);
    });
    (0, node_test_1.it)('uses the corporate legal acceptance action key, not the individual one, for corporate jobs', () => {
        strict_1.default.match(src, /actionKey: organizationId \? LegalProtectedAction\.corporatePayment : LegalProtectedAction\.customerPaymentInitiate/);
    });
});
(0, node_test_1.describe)('P0: real (non-test) job payments must not be rejected by the sandbox-only finance isolation check', () => {
    (0, node_test_1.it)('branches on job.isTestData between the strict sandbox check and the live ownership check', () => {
        const body = src.slice(src.indexOf("if (job.isTestData === true) {\n    assertPrivateFinanceIsolation"), src.indexOf("if (!isApprovedFinanceProfile"));
        strict_1.default.match(body, /assertPrivateFinanceIsolation\(providerFinance\.data\(\) \?\? \{\}, providerId, testRunId\)/);
        strict_1.default.match(body, /\} else \{\s*assertLiveFinanceOwnership\(providerFinance\.data\(\) \?\? \{\}, providerId\)/);
    });
});
