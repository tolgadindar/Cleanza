/**
 * Phase 04: string trade keys must produce child drafts (regen / report).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { previewChildDraftsFromReport } from './discovery_workplan_drafts';

describe('discovery workplan trade selection', () => {
  it('creates drafts from string selectedTrades (live payload shape)', () => {
    const preview = previewChildDraftsFromReport({
      selectedTrades: ['plumbing', 'tiling'],
      summary: 'Phase 04 string trades',
    });
    assert.equal(preview.selectionCount, 2);
    assert.equal(preview.count, 2);
  });

  it('creates drafts from object selectedTrades', () => {
    const preview = previewChildDraftsFromReport({
      selectedTrades: [
        { tradeKey: 'plumbing', label: 'Tesisat' },
        { tradeKey: 'tiling', label: 'Fayans' },
      ],
    });
    assert.equal(preview.selectionCount, 2);
    assert.equal(preview.count, 2);
  });

  it('falls back to requiredTradeKeys when selectedTrades empty', () => {
    const preview = previewChildDraftsFromReport({
      requiredTradeKeys: ['electrical'],
    });
    assert.equal(preview.selectionCount, 1);
    assert.equal(preview.count, 1);
  });

  it('returns zero drafts when no trades present', () => {
    const preview = previewChildDraftsFromReport({ summary: 'none' });
    assert.equal(preview.selectionCount, 0);
    assert.equal(preview.count, 0);
  });
});
