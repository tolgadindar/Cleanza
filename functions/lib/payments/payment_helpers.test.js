"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const iyzico_callback_1 = require("./iyzico_callback");
const root = (0, node_path_1.join)(__dirname, '..', '..');
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'payments', 'payment_helpers.ts'), 'utf8');
const callbackSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'payments', 'iyzico_callback.ts'), 'utf8');
(0, node_test_1.describe)('P1: real corporate payment reconciles its budget reservation with the actual paid amount', () => {
    (0, node_test_1.it)('applyPaidJobSideEffects consumes the reservation for corporate jobs, guarded by the same already-paid idempotency check', () => {
        const body = src.slice(src.indexOf('export async function applyPaidJobSideEffects'), src.indexOf('async function consumeCorporateBudgetReservation'));
        strict_1.default.match(body, /if \(\s*\n\s*job\?\.isPaid === true/);
        strict_1.default.match(body, /if \(job\?\.organizationId\) \{/);
        strict_1.default.match(body, /consumeCorporateBudgetReservation\(\{/);
    });
    (0, node_test_1.it)('replaces the reservation amount with the real paid gross amount and marks it consumed', () => {
        const body = src.slice(src.indexOf('async function consumeCorporateBudgetReservation'), src.indexOf('async function acceptOfferAfterPayment'));
        strict_1.default.match(body, /status: 'consumed'/);
        strict_1.default.match(body, /amount: finalAmount/);
        strict_1.default.match(body, /`bres_\$\{jobId\}`/);
    });
    (0, node_test_1.it)('the iyzico webhook passes the real gross amount (not just providerAmount) through to the side-effect applier', () => {
        strict_1.default.match(callbackSrc, /amount: Number\(intent\.grossMinor\) \/ 100/);
    });
});
(0, node_test_1.describe)('page shown after an iyzico payment', () => {
    (0, node_test_1.it)('opens the customer web app, where the payer is signed in, not the main site', () => {
        for (const ok of [true, false]) {
            const html = (0, iyzico_callback_1.paymentReturnPage)(ok);
            strict_1.default.match(html, /href="https:\/\/cleanza\.com\.tr\/takip"/);
            strict_1.default.doesNotMatch(html, /http-equiv="refresh"/);
            strict_1.default.match(html, /uygulamaya dönün/);
        }
    });
});
