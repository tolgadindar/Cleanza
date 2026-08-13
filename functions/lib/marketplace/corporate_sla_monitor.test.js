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
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'corporate_sla_monitor.ts'), 'utf8');
(0, node_test_1.describe)('P1: corporate SLA breach monitor', () => {
    (0, node_test_1.it)('only scans requests still pending approval that have not already been flagged', () => {
        strict_1.default.match(src, /where\('approvalStatus', '==', 'pending'\)/);
        strict_1.default.match(src, /where\('slaBreached', '==', false\)/);
        strict_1.default.match(src, /where\('leadResponseDeadlineAt', '<=', now\)/);
    });
    (0, node_test_1.it)('marks the job breached and writes a queryable audit record instead of only console.log', () => {
        strict_1.default.match(src, /slaBreached: true/);
        strict_1.default.match(src, /collection\('adminAuditEvents'\)/);
        strict_1.default.match(src, /action: 'corporate_sla_breach'/);
    });
    (0, node_test_1.it)('runs on a schedule, matching the reminder_worker.ts onSchedule pattern', () => {
        strict_1.default.match(src, /onSchedule\(/);
        strict_1.default.match(src, /schedule: 'every 5 minutes'/);
    });
});
