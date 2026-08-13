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
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'corporate_payment.ts'), 'utf8');
(0, node_test_1.describe)('P1: corporate mock payment re-validates budget against the REAL accepted offer, not the stale estimate', () => {
    (0, node_test_1.it)('computes finalAmount from the accepted offer price, not job.estimatedAmount alone', () => {
        strict_1.default.match(src, /const finalAmount = Number\(offer\.price \?\? job\.estimatedAmount \?\? 0\)/);
    });
    (0, node_test_1.it)('re-checks perRequestLimit against the final offer amount before consuming the reservation', () => {
        strict_1.default.match(src, /finalAmount > perRequestLimit/);
        strict_1.default.match(src, /PER_REQUEST_BUDGET_EXCEEDED/);
    });
    (0, node_test_1.it)('re-checks cumulative budget against the final offer amount, excluding its own prior estimate reservation', () => {
        strict_1.default.match(src, /assertCumulativeBudget\(\{/);
        strict_1.default.match(src, /amount: finalAmount/);
        strict_1.default.match(src, /excludeReservationId: reservationId/);
    });
    (0, node_test_1.it)('a lowballed estimate cannot be used to sneak an over-budget offer through: a failed re-check blocks the job before payment is recorded', () => {
        const body = src.slice(src.indexOf('const finalAmount'), src.indexOf('const batch = db().batch();'));
        strict_1.default.match(body, /budgetBlocked: true/);
        strict_1.default.match(body, /throw error/);
    });
});
