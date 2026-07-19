"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * Phase 04: string trade keys must produce child drafts (regen / report).
 */
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const discovery_workplan_drafts_1 = require("./discovery_workplan_drafts");
(0, node_test_1.describe)('discovery workplan trade selection', () => {
    (0, node_test_1.it)('creates drafts from string selectedTrades (live payload shape)', () => {
        const preview = (0, discovery_workplan_drafts_1.previewChildDraftsFromReport)({
            selectedTrades: ['plumbing', 'tiling'],
            summary: 'Phase 04 string trades',
        });
        strict_1.default.equal(preview.selectionCount, 2);
        strict_1.default.equal(preview.count, 2);
    });
    (0, node_test_1.it)('creates drafts from object selectedTrades', () => {
        const preview = (0, discovery_workplan_drafts_1.previewChildDraftsFromReport)({
            selectedTrades: [
                { tradeKey: 'plumbing', label: 'Tesisat' },
                { tradeKey: 'tiling', label: 'Fayans' },
            ],
        });
        strict_1.default.equal(preview.selectionCount, 2);
        strict_1.default.equal(preview.count, 2);
    });
    (0, node_test_1.it)('falls back to requiredTradeKeys when selectedTrades empty', () => {
        const preview = (0, discovery_workplan_drafts_1.previewChildDraftsFromReport)({
            requiredTradeKeys: ['electrical'],
        });
        strict_1.default.equal(preview.selectionCount, 1);
        strict_1.default.equal(preview.count, 1);
    });
    (0, node_test_1.it)('returns zero drafts when no trades present', () => {
        const preview = (0, discovery_workplan_drafts_1.previewChildDraftsFromReport)({ summary: 'none' });
        strict_1.default.equal(preview.selectionCount, 0);
        strict_1.default.equal(preview.count, 0);
    });
});
