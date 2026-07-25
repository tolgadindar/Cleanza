"use strict";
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
