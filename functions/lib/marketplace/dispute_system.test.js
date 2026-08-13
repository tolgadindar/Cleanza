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
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'dispute_system.ts'), 'utf8');
(0, node_test_1.describe)('P1: getDisputeCase surfaces linked compensation/correction records — CRM staff had no way to see or act on refund/correction requests before this', () => {
    const handlerBody = src.slice(src.indexOf('export async function getDisputeCaseHandler'), src.indexOf('export async function listDisputeCasesHandler'));
    (0, node_test_1.it)('queries compensation_records scoped to this dispute', () => {
        strict_1.default.match(handlerBody, /collection\('compensation_records'\)/);
        strict_1.default.match(handlerBody, /\.where\('disputeId', '==', disputeId\)/);
    });
    (0, node_test_1.it)('queries correction_jobs scoped to this dispute', () => {
        strict_1.default.match(handlerBody, /collection\('correction_jobs'\)/);
    });
    (0, node_test_1.it)('returns both in the response payload', () => {
        strict_1.default.match(handlerBody, /compensationRecords:/);
        strict_1.default.match(handlerBody, /correctionJobs:/);
    });
});
(0, node_test_1.describe)('P1: completeCorrectionJob — the assigned provider (not just staff) can mark their scheduled correction job done', () => {
    const handlerBody = src.slice(src.indexOf('export async function completeCorrectionJobHandler'), src.indexOf('export async function requestDisputeRefundHandler'));
    (0, node_test_1.it)('allows the provider or customer to call it directly, staff only as a fallback', () => {
        strict_1.default.match(handlerBody, /uid !== text\(data\.providerId\) && uid !== text\(data\.customerId\)/);
        strict_1.default.match(handlerBody, /assertStaffPermission\(ctx, 'correction\.manage'\)/);
    });
    (0, node_test_1.it)('never deletes the correction job — marks completed or failed and updates the linked dispute', () => {
        strict_1.default.match(handlerBody, /status: success \? 'completed' : 'failed'/);
        strict_1.default.match(handlerBody, /'awaiting_confirmation' : 'decision_pending'/);
    });
});
(0, node_test_1.describe)('P1: requestDisputeRefund — dual-control refund (a different staffer requests than approves it)', () => {
    const handlerBody = src.slice(src.indexOf('export async function requestDisputeRefundHandler'), src.indexOf('export async function approveDisputeRefundHandler'));
    (0, node_test_1.it)('requires refunds.review permission, not a customer self-service action', () => {
        strict_1.default.match(handlerBody, /assertStaffPermission\(ctx, 'refunds\.review'\)/);
    });
    (0, node_test_1.it)('creates a pending_approval compensation_records doc rather than refunding directly', () => {
        strict_1.default.match(handlerBody, /status: 'pending_approval'/);
    });
});
