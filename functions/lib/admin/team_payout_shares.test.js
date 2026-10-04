"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const team_payout_shares_1 = require("./team_payout_shares");
const base = {
    providerAmountMinor: 250000,
    leaderId: 'leader',
    teamMemberIds: new Set(['leader', 'a', 'b']),
};
(0, node_test_1.describe)('evaluateTeamPayoutShares', () => {
    (0, node_test_1.it)('accepts a split and leaves the remainder with the leader', () => {
        const result = (0, team_payout_shares_1.evaluateTeamPayoutShares)({
            ...base,
            shares: [{ memberId: 'a', amountMinor: 100000 }, { memberId: 'b', amountMinor: 50000 }],
        });
        strict_1.default.equal(result.ok, true);
        if (result.ok)
            strict_1.default.equal(result.leaderRemainderMinor, 100000);
    });
    (0, node_test_1.it)('allows an empty split (everything stays with the leader)', () => {
        const result = (0, team_payout_shares_1.evaluateTeamPayoutShares)({ ...base, shares: [] });
        strict_1.default.equal(result.ok, true);
        if (result.ok)
            strict_1.default.equal(result.leaderRemainderMinor, 250000);
    });
    (0, node_test_1.it)('rejects totals above the payable amount', () => {
        const result = (0, team_payout_shares_1.evaluateTeamPayoutShares)({
            ...base,
            shares: [{ memberId: 'a', amountMinor: 200000 }, { memberId: 'b', amountMinor: 60000 }],
        });
        strict_1.default.equal(result.ok, false);
    });
    (0, node_test_1.it)('rejects the leader, non-members, duplicates and bad amounts', () => {
        for (const shares of [
            [{ memberId: 'leader', amountMinor: 1000 }],
            [{ memberId: 'stranger', amountMinor: 1000 }],
            [{ memberId: 'a', amountMinor: 1000 }, { memberId: 'a', amountMinor: 2000 }],
            [{ memberId: 'a', amountMinor: 0 }],
            [{ memberId: 'a', amountMinor: -5 }],
            [{ memberId: 'a', amountMinor: 10.5 }],
            [{ memberId: '', amountMinor: 1000 }],
        ]) {
            strict_1.default.equal((0, team_payout_shares_1.evaluateTeamPayoutShares)({ ...base, shares }).ok, false);
        }
    });
    (0, node_test_1.it)('rejects a missing amount or a non-list payload', () => {
        strict_1.default.equal((0, team_payout_shares_1.evaluateTeamPayoutShares)({ ...base, providerAmountMinor: 0, shares: [] }).ok, false);
        strict_1.default.equal((0, team_payout_shares_1.evaluateTeamPayoutShares)({ ...base, shares: 'nope' }).ok, false);
    });
});
