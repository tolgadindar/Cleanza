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
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'payments', 'change_order_checkout.ts'), 'utf8');
const handlerBody = src.slice(src.indexOf('export async function createChangeOrderCheckoutSessionHandler'), src.indexOf('export const createChangeOrderCheckoutSession'));
(0, node_test_1.describe)('P0: createChangeOrderCheckoutSession — real payment for a Change Order price delta (mock-only path was the only option before this)', () => {
    (0, node_test_1.it)('charges only the price delta, not the full job price', () => {
        strict_1.default.match(handlerBody, /deltaProviderAmount = newPrice - oldPrice/);
        strict_1.default.match(handlerBody, /deltaProviderAmount <= 0/);
    });
    (0, node_test_1.it)('does not support corporate jobs yet — explicit, not silent', () => {
        strict_1.default.match(handlerBody, /job\.organizationId/);
        strict_1.default.match(handlerBody, /Kurumsal işler için ek iş ödemesi henüz desteklenmiyor/);
    });
    (0, node_test_1.it)('only the job owner can pay for a change order', () => {
        strict_1.default.match(handlerBody, /String\(job\.customerId \?\? job\.userId \?\? ''\) !== uid/);
    });
    (0, node_test_1.it)('requires the same provider payment-profile checks as a normal job payment (no split-payment shortcut)', () => {
        strict_1.default.match(handlerBody, /subMerchantKey/);
        strict_1.default.match(handlerBody, /assertPrivateFinanceIsolation/);
        strict_1.default.match(handlerBody, /isApprovedFinanceProfile/);
    });
    (0, node_test_1.it)('P0: a real (non-test) change order payment uses live finance ownership, not the sandbox-only isolation check', () => {
        strict_1.default.match(handlerBody, /if \(job\.isTestData === true\) \{\s*assertPrivateFinanceIsolation/);
        strict_1.default.match(handlerBody, /\} else \{\s*assertLiveFinanceOwnership\(providerFinance\.data\(\) \?\? \{\}, providerId\)/);
    });
    (0, node_test_1.it)('runs the same fixed commission/VAT pricing engine as every other payment, not a bespoke calculation', () => {
        strict_1.default.match(handlerBody, /calculateCleanzaPricing\(providerMinor \/ 100, await readFinanceConfig\(\)\)/);
        strict_1.default.match(handlerBody, /assertMoneyEquation\(grossMinor, platformMinor, providerMinor\)/);
    });
    (0, node_test_1.it)('tags the payment record so the webhook can tell it apart from a normal job payment', () => {
        strict_1.default.match(handlerBody, /paymentType: 'change_order'/);
    });
    (0, node_test_1.it)('is registered as a callable in index.ts', () => {
        const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'index.ts'), 'utf8');
        strict_1.default.match(indexSrc, /createChangeOrderCheckoutSession/);
    });
});
(0, node_test_1.describe)('P0: iyzico webhook activates a Change Order instead of a job when paymentType is change_order', () => {
    const callbackSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'payments', 'iyzico_callback.ts'), 'utf8');
    (0, node_test_1.it)('branches on paymentType before applying normal job-paid side effects', () => {
        strict_1.default.match(callbackSrc, /intent\.paymentType === 'change_order'/);
        strict_1.default.match(callbackSrc, /applyChangeOrderPaymentSideEffects/);
    });
});
(0, node_test_1.describe)('P0: applyChangeOrderPaymentSideEffects — shares the same activation write as the mock-payment path', () => {
    const closureSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'phase10_closure.ts'), 'utf8');
    const fnBody = closureSrc.slice(closureSrc.indexOf('export async function applyChangeOrderPaymentSideEffects'), closureSrc.indexOf('/** Strict Super Test mock payment'));
    (0, node_test_1.it)('is idempotent — does nothing if already activated', () => {
        strict_1.default.match(fnBody, /String\(co\.status\) === 'activated'\) return/);
    });
    (0, node_test_1.it)('resumes the original job context by setting activeChangeOrderId, never creating a second project', () => {
        strict_1.default.match(fnBody, /activeChangeOrderId: changeOrderId/);
    });
});
