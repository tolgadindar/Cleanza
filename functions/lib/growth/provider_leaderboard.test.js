"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const entries = [
    { rank: 1, providerId: 'usta1', providerName: 'Ali', completedJobs: 1, avgRating: 5, netEarnings: 400, score: 5 },
    { rank: 2, providerId: 'usta2', providerName: 'Veli', completedJobs: 1, avgRating: 4, netEarnings: 900, score: 4 },
];
/* eslint-disable @typescript-eslint/no-var-requires */
require('../test_accounts/admin_sdk').adminFirestore = () => ({
    collection: (name) => ({
        doc: () => ({ get: async () => ({ exists: true, data: () => (name === 'users' ? { isProvider: true } : { entries }) }) }),
    }),
});
const { getProviderLeaderboardHandler } = require('./provider_leaderboard');
/* eslint-enable @typescript-eslint/no-var-requires */
(0, node_test_1.test)("an usta gets only their own earnings, not another usta's", async () => {
    const board = await getProviderLeaderboardHandler({
        auth: { uid: 'usta1' }, data: { periodType: 'week', view: 'provider' }, rawRequest: { headers: {} },
    });
    strict_1.default.equal(board.entries.length, 2);
    strict_1.default.equal(board.entries[0].netEarnings, 400);
    strict_1.default.ok(!JSON.stringify(board.entries[1]).includes('900'));
    strict_1.default.equal(board.entries[1].providerName, 'Veli');
});
