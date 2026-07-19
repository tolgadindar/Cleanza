"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const team_leader_authority_1 = require("../marketplace/team_leader_authority");
(0, node_test_1.describe)('team_leader_authority', () => {
    (0, node_test_1.it)('prefers teamLeaderId', () => {
        strict_1.default.equal((0, team_leader_authority_1.resolveTeamLeaderId)({
            teamLeaderId: 'L1',
            ownerId: 'O1',
            leaderIds: ['X'],
        }), 'L1');
    });
    (0, node_test_1.it)('falls back to ownerId', () => {
        strict_1.default.equal((0, team_leader_authority_1.resolveTeamLeaderId)({ ownerId: 'O9' }), 'O9');
    });
    (0, node_test_1.it)('normalization collapses multiple leaders', () => {
        const patch = (0, team_leader_authority_1.teamLeaderNormalizationPatch)({
            ownerId: 'O1',
            leaderIds: ['A', 'O1'],
            managerIds: ['M'],
        });
        strict_1.default.ok(patch);
        strict_1.default.equal(patch.teamLeaderId, 'O1');
        strict_1.default.deepEqual(patch.leaderIds, ['O1']);
        strict_1.default.deepEqual(patch.managerIds, []);
    });
    (0, node_test_1.it)('normalization is idempotent', () => {
        strict_1.default.equal((0, team_leader_authority_1.teamLeaderNormalizationPatch)({
            teamLeaderId: 'L1',
            leaderIds: ['L1'],
            managerIds: [],
        }), null);
    });
});
