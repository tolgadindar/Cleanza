"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const staff_permissions_1 = require("./staff_permissions");
(0, node_test_1.default)('customer_support_agent defaults are least privilege', () => {
    const perms = (0, staff_permissions_1.defaultPermissionsForRoleTemplate)('customer_support_agent');
    strict_1.default.equal(perms['crm.access'], true);
    strict_1.default.equal(perms['dashboard.read'], true);
    strict_1.default.equal(perms['customers.read'], true);
    strict_1.default.equal(perms['jobs.read'], true);
    strict_1.default.equal(perms['staff.permissions_manage'], false);
    strict_1.default.equal(perms['providers.suspend'], false);
});
(0, node_test_1.default)('emergency dispatch agent cannot manage accounting', () => {
    const perms = (0, staff_permissions_1.defaultPermissionsForRoleTemplate)('emergency_dispatch_agent');
    strict_1.default.equal(perms['emergency.invite'], true);
    strict_1.default.equal(perms['operational_location.read'], true);
    strict_1.default.equal(perms['accounting.review'], false);
    strict_1.default.equal(perms['vouchers.manage'], false);
});
(0, node_test_1.default)('explicit permission overrides win over template defaults', () => {
    const merged = (0, staff_permissions_1.mergePermissionOverrides)('customer_support_agent', {
        'accounting.review': true,
        'customers.read': false,
    });
    strict_1.default.equal(merged['accounting.review'], true);
    strict_1.default.equal(merged['customers.read'], false);
});
(0, node_test_1.default)('suspended employment is inactive', () => {
    strict_1.default.equal((0, staff_permissions_1.isStaffEmploymentActive)({ employmentStatus: 'suspended', isActive: true }), false);
    strict_1.default.equal((0, staff_permissions_1.isStaffEmploymentActive)({ employmentStatus: 'active', isActive: true }), true);
});
(0, node_test_1.default)('protected super admin uid is canonical owner', () => {
    strict_1.default.equal(staff_permissions_1.PROTECTED_SUPER_ADMIN_UID, '43Dzs7UYFZSdFgLlXuq2n7CM39k1');
});
(0, node_test_1.default)('permissions map includes every scope exactly once', () => {
    const map = (0, staff_permissions_1.permissionsMapFromScopes)(['crm.access']);
    strict_1.default.equal(Object.keys(map).length >= 30, true);
    strict_1.default.equal(map['crm.access'], true);
    strict_1.default.equal(map['staff.create'], false);
});
// 2026-12-13: an account created as operations manager was moved to the seller
// caller role from CRM > Çalışanlar. The form submits every switch, the old
// permissions rode along as overrides, and the role change changed nothing.
const trueScopes = (perms) => Object.keys(perms).filter((scope) => perms[scope]).sort();
(0, node_test_1.default)('a role change gives the new role its own permissions, not the old ones', () => {
    const stored = (0, staff_permissions_1.defaultPermissionsForRoleTemplate)('operations_manager');
    strict_1.default.equal(stored['seller_prospects.work'], false);
    const next = (0, staff_permissions_1.resolvePermissionsForUpdate)({
        currentRoleTemplate: 'operations_manager',
        nextRoleTemplate: 'seller_outreach_agent',
        stored,
        submitted: { ...stored },
    });
    strict_1.default.deepEqual(trueScopes(next), ['crm.access', 'seller_prospects.work']);
    strict_1.default.deepEqual(next, (0, staff_permissions_1.defaultPermissionsForRoleTemplate)('seller_outreach_agent'));
});
(0, node_test_1.default)('a role change keeps only the switches flipped in the same save', () => {
    const stored = (0, staff_permissions_1.defaultPermissionsForRoleTemplate)('operations_manager');
    const next = (0, staff_permissions_1.resolvePermissionsForUpdate)({
        currentRoleTemplate: 'operations_manager',
        nextRoleTemplate: 'seller_outreach_agent',
        stored,
        submitted: { ...stored, 'tasks.read': false, 'seller_prospects.work': true, 'audit.read': !stored['audit.read'] },
    });
    strict_1.default.equal(next['seller_prospects.work'], true);
    strict_1.default.equal(next['tasks.read'], false);
    strict_1.default.equal(next['audit.read'], !stored['audit.read']);
    strict_1.default.equal(next['providers.approve'], false, 'an untouched manager permission does not follow');
});
(0, node_test_1.default)('a role change with a missing or partial stored map still lands on the new defaults', () => {
    for (const stored of [undefined, null, {}, { 'customers.read': true }]) {
        const next = (0, staff_permissions_1.resolvePermissionsForUpdate)({
            currentRoleTemplate: 'customer_support_agent',
            nextRoleTemplate: 'seller_outreach_agent',
            stored,
            submitted: { 'customers.read': stored && 'customers.read' in stored ? true : false },
        });
        strict_1.default.deepEqual(trueScopes(next), ['crm.access', 'seller_prospects.work']);
    }
});
(0, node_test_1.default)('with the same role stored overrides stay and submitted switches win', () => {
    const stored = { ...(0, staff_permissions_1.defaultPermissionsForRoleTemplate)('customer_support_agent'), 'accounting.review': true };
    const next = (0, staff_permissions_1.resolvePermissionsForUpdate)({
        currentRoleTemplate: 'customer_support_agent',
        nextRoleTemplate: ' customer_support_agent ',
        stored,
        submitted: { 'customers.read': false, 'not.a.scope': true, 'audit.read': 'yes' },
    });
    strict_1.default.equal(next['accounting.review'], true, 'an earlier custom permission is kept');
    strict_1.default.equal(next['customers.read'], false);
    strict_1.default.equal(next['audit.read'], (0, staff_permissions_1.defaultPermissionsForRoleTemplate)('customer_support_agent')['audit.read']);
    strict_1.default.equal('not.a.scope' in next, false);
});
(0, node_test_1.default)('the permissions handler resolves through the role-aware helper and checks a new role', async () => {
    const { readFileSync } = await Promise.resolve().then(() => __importStar(require('node:fs')));
    const { join } = await Promise.resolve().then(() => __importStar(require('node:path')));
    const src = readFileSync(join(__dirname, '..', '..', 'src', 'admin', 'staff_management.ts'), 'utf8');
    const handler = src.slice(src.indexOf('export async function updateStaffPermissionsHandler'));
    const body = handler.slice(0, 10 + handler.slice(10).search(/\n(export )?(async )?function /));
    strict_1.default.match(body, /resolvePermissionsForUpdate\(\{/);
    strict_1.default.doesNotMatch(body, /mergePermissionOverrides\(/);
    strict_1.default.match(body, /roleTemplate !== currentRoleTemplate[\s\S]*ROLE_TEMPLATES\.includes[\s\S]*super_admin[\s\S]*isProtectedSuperAdmin/);
});
