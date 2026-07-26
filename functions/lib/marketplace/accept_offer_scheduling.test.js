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
(0, node_test_1.describe)('accept offer scheduling gate', () => {
    (0, node_test_1.it)('routes offer acceptance through assertOfferSchedulingCapacity', () => {
        const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'lib/marketplace/accept_offer_for_job.js'), 'utf8');
        strict_1.default.match(src, /assertOfferSchedulingCapacity/);
        strict_1.default.doesNotMatch(src, /validateSchedulingAssignment\(/);
    });
    (0, node_test_1.it)('writes scheduling payload when acceptance succeeds', () => {
        const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'lib/marketplace/accept_offer_for_job.js'), 'utf8');
        strict_1.default.match(src, /job_scheduling/);
        strict_1.default.match(src, /schedulingValidation\.schedule/);
    });
});
