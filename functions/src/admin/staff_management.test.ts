import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PROTECTED_SUPER_ADMIN_UID,
  defaultPermissionsForRoleTemplate,
  isStaffEmploymentActive,
  mergePermissionOverrides,
  permissionsMapFromScopes,
} from './staff_permissions';

test('customer_support_agent defaults are least privilege', () => {
  const perms = defaultPermissionsForRoleTemplate('customer_support_agent');
  assert.equal(perms['crm.access'], true);
  assert.equal(perms['dashboard.read'], true);
  assert.equal(perms['customers.read'], true);
  assert.equal(perms['jobs.read'], true);
  assert.equal(perms['staff.permissions_manage'], false);
  assert.equal(perms['providers.suspend'], false);
});

test('emergency dispatch agent cannot manage accounting', () => {
  const perms = defaultPermissionsForRoleTemplate('emergency_dispatch_agent');
  assert.equal(perms['emergency.invite'], true);
  assert.equal(perms['operational_location.read'], true);
  assert.equal(perms['accounting.review'], false);
  assert.equal(perms['vouchers.manage'], false);
});

test('explicit permission overrides win over template defaults', () => {
  const merged = mergePermissionOverrides('customer_support_agent', {
    'accounting.review': true,
    'customers.read': false,
  });
  assert.equal(merged['accounting.review'], true);
  assert.equal(merged['customers.read'], false);
});

test('suspended employment is inactive', () => {
  assert.equal(isStaffEmploymentActive({ employmentStatus: 'suspended', isActive: true }), false);
  assert.equal(isStaffEmploymentActive({ employmentStatus: 'active', isActive: true }), true);
});

test('protected super admin uid is canonical owner', () => {
  assert.equal(PROTECTED_SUPER_ADMIN_UID, '43Dzs7UYFZSdFgLlXuq2n7CM39k1');
});

test('permissions map includes every scope exactly once', () => {
  const map = permissionsMapFromScopes(['crm.access']);
  assert.equal(Object.keys(map).length >= 30, true);
  assert.equal(map['crm.access'], true);
  assert.equal(map['staff.create'], false);
});
