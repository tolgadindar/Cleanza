"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * Unit tests for canonical work-package ordering (Phase 06).
 */
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const canonical_work_package_order_1 = require("./canonical_work_package_order");
const discovery_workplan_drafts_1 = require("./discovery_workplan_drafts");
(0, node_test_1.describe)('canonical_work_package_order', () => {
    (0, node_test_1.it)('normalizes plumbing/tiling aliases', () => {
        strict_1.default.equal((0, canonical_work_package_order_1.normalizeTradeId)('plumbing'), 'plumbing_infrastructure');
        strict_1.default.equal((0, canonical_work_package_order_1.normalizeTradeId)('tiling'), 'tile_ceramic');
    });
    (0, node_test_1.it)('assigns unique sequenceIndex and deps for plumbing → tiling', () => {
        const plans = (0, canonical_work_package_order_1.buildOrderedTradePlans)(['tiling', 'plumbing']);
        strict_1.default.equal(plans.length, 2);
        strict_1.default.equal(plans[0].tradeId, 'plumbing_infrastructure');
        strict_1.default.equal(plans[0].sequenceIndex, 0);
        strict_1.default.deepEqual(plans[0].dependsOnTradeIds, []);
        strict_1.default.equal(plans[1].tradeId, 'tile_ceramic');
        strict_1.default.equal(plans[1].sequenceIndex, 1);
        strict_1.default.ok(plans[1].dependsOnTradeIds.includes('plumbing_infrastructure'));
    });
    (0, node_test_1.it)('is idempotent for the same trade set', () => {
        const a = (0, canonical_work_package_order_1.buildOrderedTradePlans)(['plumbing', 'tiling']);
        const b = (0, canonical_work_package_order_1.buildOrderedTradePlans)(['tiling', 'plumbing']);
        strict_1.default.deepEqual(a.map((p) => [p.tradeId, p.sequenceIndex, p.dependsOnTradeIds]), b.map((p) => [p.tradeId, p.sequenceIndex, p.dependsOnTradeIds]));
    });
});
(0, node_test_1.describe)('buildChildDrafts Phase 06', () => {
    (0, node_test_1.it)('string trades produce unique sequences and deps', () => {
        const drafts = (0, discovery_workplan_drafts_1.buildChildDrafts)([], {
            selectedTrades: ['plumbing', 'tiling'],
            summary: 'test',
        });
        strict_1.default.equal(drafts.length, 2);
        strict_1.default.equal(drafts[0].sequenceIndex, 0);
        strict_1.default.equal(drafts[1].sequenceIndex, 1);
        strict_1.default.notEqual(drafts[0].sequenceIndex, drafts[1].sequenceIndex);
        strict_1.default.ok(drafts[1].dependsOnTradeIds.includes('plumbing_infrastructure'));
    });
    (0, node_test_1.it)('structured trades match string order', () => {
        const stringDrafts = (0, discovery_workplan_drafts_1.buildChildDrafts)([], {
            selectedTrades: ['plumbing', 'tiling'],
        });
        const structured = (0, discovery_workplan_drafts_1.buildChildDrafts)([], {
            selectedTrades: [
                { tradeKey: 'tiling', label: 'Seramik', priority: 2 },
                { tradeKey: 'plumbing', label: 'Tesisat', priority: 1 },
            ],
        });
        strict_1.default.deepEqual(stringDrafts.map((d) => d.tradeId), structured.map((d) => d.tradeId));
        strict_1.default.deepEqual(stringDrafts.map((d) => d.sequenceIndex), structured.map((d) => d.sequenceIndex));
    });
});
