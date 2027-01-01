"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const query_pages_1 = require("./query_pages");
/** A query over `ids` that knows only limit and startAfter. */
function fakeQuery(ids, from = 0, size = Infinity) {
    return {
        limit: (n) => fakeQuery(ids, from, n),
        startAfter: (doc) => fakeQuery(ids, ids.indexOf(doc.id) + 1, size),
        get: async () => ({ docs: ids.slice(from, from + size).map((id) => ({ id })) }),
    };
}
(0, node_test_1.describe)('readPages', () => {
    for (const total of [0, 2, 3, 6, 7]) {
        (0, node_test_1.it)(`returns all ${total} documents once, three at a time`, async () => {
            const ids = Array.from({ length: total }, (_, i) => i + 1);
            strict_1.default.deepEqual((await (0, query_pages_1.readPages)(fakeQuery(ids), 3)).map((d) => Number(d.id)), ids);
        });
    }
});
