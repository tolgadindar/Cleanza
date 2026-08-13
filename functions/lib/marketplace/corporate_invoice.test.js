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
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'corporate_invoice.ts'), 'utf8');
const handlerBody = src.slice(src.indexOf('export async function getCorporateJobInvoiceDataHandler'), src.indexOf('export const getCorporateJobInvoiceData'));
(0, node_test_1.describe)('P2: getCorporateJobInvoiceData — internal corporate invoice record, not official e-Fatura', () => {
    (0, node_test_1.it)('is explicitly marked as not an official e-Fatura', () => {
        strict_1.default.match(handlerBody, /isOfficialEInvoice: false/);
    });
    (0, node_test_1.it)('only lets an org member with finance authority read invoice data', () => {
        strict_1.default.match(handlerBody, /membershipCanFinance\(membership\)/);
        strict_1.default.match(handlerBody, /permission-denied/);
    });
    (0, node_test_1.it)('rejects jobs that are not corporate (no organizationId)', () => {
        strict_1.default.match(handlerBody, /!organizationId/);
        strict_1.default.match(handlerBody, /Bu iş kurumsal bir işe ait değil/);
    });
    (0, node_test_1.it)('refuses to produce an invoice unless a payment was actually captured', () => {
        strict_1.default.match(src, /CAPTURED_PAYMENT_STATES = new Set\(\[\s*'paid_held',\s*'provider_release_approved',\s*'release_pending',\s*'release_failed',\s*\]\)/);
        strict_1.default.match(handlerBody, /!CAPTURED_PAYMENT_STATES\.has\(state\)/);
    });
    (0, node_test_1.it)('computes amounts from the server-stored payment record — never trusts client-supplied pricing', () => {
        strict_1.default.match(handlerBody, /payment\.grossMinor/);
        strict_1.default.match(handlerBody, /payment\.providerAmountMinor/);
        strict_1.default.doesNotMatch(handlerBody, /request\.data\?\.(customerTotal|amount|price)/);
    });
    (0, node_test_1.it)('uses the fixed platform VAT rate, not an admin-editable override', () => {
        strict_1.default.match(handlerBody, /DEFAULT_FINANCE_CONFIG\.vatRate/);
    });
    (0, node_test_1.it)('is registered as a callable in index.ts', () => {
        const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'index.ts'), 'utf8');
        strict_1.default.match(indexSrc, /getCorporateJobInvoiceData/);
    });
});
