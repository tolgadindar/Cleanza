import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readPages } from './query_pages';

/** A query over `ids` that knows only limit and startAfter. */
function fakeQuery(ids: number[], from = 0, size = Infinity): FirebaseFirestore.Query {
  return {
    limit: (n: number) => fakeQuery(ids, from, n),
    startAfter: (doc: { id: number }) => fakeQuery(ids, ids.indexOf(doc.id) + 1, size),
    get: async () => ({ docs: ids.slice(from, from + size).map((id) => ({ id })) }),
  } as unknown as FirebaseFirestore.Query;
}

describe('readPages', () => {
  for (const total of [0, 2, 3, 6, 7]) {
    it(`returns all ${total} documents once, three at a time`, async () => {
      const ids = Array.from({ length: total }, (_, i) => i + 1);
      assert.deepEqual((await readPages(fakeQuery(ids), 3)).map((d) => Number(d.id)), ids);
    });
  }
});
