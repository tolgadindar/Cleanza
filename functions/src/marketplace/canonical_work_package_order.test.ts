/**
 * Unit tests for canonical work-package ordering (Phase 06).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderedTradePlans,
  normalizeTradeId,
} from './canonical_work_package_order';
import { buildChildDrafts } from './discovery_workplan_drafts';

describe('canonical_work_package_order', () => {
  it('normalizes plumbing/tiling aliases', () => {
    assert.equal(normalizeTradeId('plumbing'), 'plumbing_infrastructure');
    assert.equal(normalizeTradeId('tiling'), 'tile_ceramic');
  });

  it('assigns unique sequenceIndex and deps for plumbing → tiling', () => {
    const plans = buildOrderedTradePlans(['tiling', 'plumbing']);
    assert.equal(plans.length, 2);
    assert.equal(plans[0].tradeId, 'plumbing_infrastructure');
    assert.equal(plans[0].sequenceIndex, 0);
    assert.deepEqual(plans[0].dependsOnTradeIds, []);
    assert.equal(plans[1].tradeId, 'tile_ceramic');
    assert.equal(plans[1].sequenceIndex, 1);
    assert.ok(plans[1].dependsOnTradeIds.includes('plumbing_infrastructure'));
  });

  it('is idempotent for the same trade set', () => {
    const a = buildOrderedTradePlans(['plumbing', 'tiling']);
    const b = buildOrderedTradePlans(['tiling', 'plumbing']);
    assert.deepEqual(
      a.map((p) => [p.tradeId, p.sequenceIndex, p.dependsOnTradeIds]),
      b.map((p) => [p.tradeId, p.sequenceIndex, p.dependsOnTradeIds]),
    );
  });
});

describe('buildChildDrafts Phase 06', () => {
  it('string trades produce unique sequences and deps', () => {
    const drafts = buildChildDrafts([], {
      selectedTrades: ['plumbing', 'tiling'],
      summary: 'test',
    });
    assert.equal(drafts.length, 2);
    assert.equal(drafts[0].sequenceIndex, 0);
    assert.equal(drafts[1].sequenceIndex, 1);
    assert.notEqual(drafts[0].sequenceIndex, drafts[1].sequenceIndex);
    assert.ok(drafts[1].dependsOnTradeIds.includes('plumbing_infrastructure'));
  });

  it('structured trades match string order', () => {
    const stringDrafts = buildChildDrafts([], {
      selectedTrades: ['plumbing', 'tiling'],
    });
    const structured = buildChildDrafts([], {
      selectedTrades: [
        { tradeKey: 'tiling', label: 'Seramik', priority: 2 },
        { tradeKey: 'plumbing', label: 'Tesisat', priority: 1 },
      ],
    });
    assert.deepEqual(
      stringDrafts.map((d) => d.tradeId),
      structured.map((d) => d.tradeId),
    );
    assert.deepEqual(
      stringDrafts.map((d) => d.sequenceIndex),
      structured.map((d) => d.sequenceIndex),
    );
  });
});
