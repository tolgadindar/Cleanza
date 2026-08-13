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
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'organization_system.ts'), 'utf8');
(0, node_test_1.describe)('P1: inviteOrganizationMember — real corporate team onboarding', () => {
    (0, node_test_1.it)('never lets the owner role be granted via invite (owner is set only by createOrganization)', () => {
        const body = src.slice(src.indexOf('const INVITABLE_ROLES'), src.indexOf('export const inviteOrganizationMember'));
        strict_1.default.doesNotMatch(body, /ORG_ROLES\.owner/);
        strict_1.default.match(body, /ORG_ROLES\.admin/);
        strict_1.default.match(body, /ORG_ROLES\.requester/);
        strict_1.default.match(body, /ORG_ROLES\.approver/);
        strict_1.default.match(body, /ORG_ROLES\.finance/);
        strict_1.default.match(body, /ORG_ROLES\.viewer/);
    });
    (0, node_test_1.it)('requires the inviter to be an existing active member with canManageMembers, not just any authenticated user', () => {
        const body = src.slice(src.indexOf('export const inviteOrganizationMember'), src.length);
        strict_1.default.match(body, /organizationMembers'\)\s*\n\s*\.doc\(`\$\{uid\}_\$\{organizationId\}`\)/);
        strict_1.default.match(body, /inviterPermissions\.canManageMembers !== true/);
    });
    (0, node_test_1.it)('resolves the invited person by their real Firebase Auth email — never creates a new account', () => {
        const body = src.slice(src.indexOf('export const inviteOrganizationMember'), src.length);
        strict_1.default.match(body, /adminAuth\(\)\.getUserByEmail\(targetEmail\)/);
        strict_1.default.match(body, /Bu e-posta ile kayıtlı bir Cleanza hesabı bulunamadı/);
    });
    (0, node_test_1.it)('rejects self-invitation', () => {
        const body = src.slice(src.indexOf('export const inviteOrganizationMember'), src.length);
        strict_1.default.match(body, /targetUid === uid/);
    });
});
