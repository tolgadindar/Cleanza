import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PROTECTED_SUPER_ADMIN_UID,
  defaultPermissionsForRoleTemplate,
  isStaffEmploymentActive,
  mergePermissionOverrides,
  permissionsMapFromScopes,
  resolvePermissionsForUpdate,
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

// 2026-12-13: an account created as operations manager was moved to the seller
// caller role from CRM > Çalışanlar. The form submits every switch, the old
// permissions rode along as overrides, and the role change changed nothing.
const trueScopes = (perms: Record<string, boolean>) =>
  Object.keys(perms).filter((scope) => perms[scope]).sort();

test('a role change gives the new role its own permissions, not the old ones', () => {
  const stored = defaultPermissionsForRoleTemplate('operations_manager');
  assert.equal(stored['seller_prospects.work'], false);
  const next = resolvePermissionsForUpdate({
    currentRoleTemplate: 'operations_manager',
    nextRoleTemplate: 'seller_outreach_agent',
    stored,
    submitted: { ...stored },
  });
  assert.deepEqual(trueScopes(next), ['crm.access', 'seller_prospects.work']);
  assert.deepEqual(next, defaultPermissionsForRoleTemplate('seller_outreach_agent'));
});

test('a role change keeps only the switches flipped in the same save', () => {
  const stored = defaultPermissionsForRoleTemplate('operations_manager');
  const next = resolvePermissionsForUpdate({
    currentRoleTemplate: 'operations_manager',
    nextRoleTemplate: 'seller_outreach_agent',
    stored,
    submitted: { ...stored, 'tasks.read': false, 'seller_prospects.work': true, 'audit.read': !stored['audit.read'] },
  });
  assert.equal(next['seller_prospects.work'], true);
  assert.equal(next['tasks.read'], false);
  assert.equal(next['audit.read'], !stored['audit.read']);
  assert.equal(next['providers.approve'], false, 'an untouched manager permission does not follow');
});

test('a role change with a missing or partial stored map still lands on the new defaults', () => {
  for (const stored of [undefined, null, {}, { 'customers.read': true }]) {
    const next = resolvePermissionsForUpdate({
      currentRoleTemplate: 'customer_support_agent',
      nextRoleTemplate: 'seller_outreach_agent',
      stored,
      submitted: { 'customers.read': stored && 'customers.read' in stored ? true : false },
    });
    assert.deepEqual(trueScopes(next), ['crm.access', 'seller_prospects.work']);
  }
});

test('with the same role stored overrides stay and submitted switches win', () => {
  const stored = { ...defaultPermissionsForRoleTemplate('customer_support_agent'), 'accounting.review': true };
  const next = resolvePermissionsForUpdate({
    currentRoleTemplate: 'customer_support_agent',
    nextRoleTemplate: ' customer_support_agent ',
    stored,
    submitted: { 'customers.read': false, 'not.a.scope': true, 'audit.read': 'yes' },
  });
  assert.equal(next['accounting.review'], true, 'an earlier custom permission is kept');
  assert.equal(next['customers.read'], false);
  assert.equal(next['audit.read'], defaultPermissionsForRoleTemplate('customer_support_agent')['audit.read']);
  assert.equal('not.a.scope' in next, false);
});

test('the permissions handler resolves through the role-aware helper and checks a new role', async () => {
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const src = readFileSync(join(__dirname, '..', '..', 'src', 'admin', 'staff_management.ts'), 'utf8');
  const handler = src.slice(src.indexOf('export async function updateStaffPermissionsHandler'));
  const body = handler.slice(0, 10 + handler.slice(10).search(/\n(export )?(async )?function /));
  assert.match(body, /resolvePermissionsForUpdate\(\{/);
  assert.doesNotMatch(body, /mergePermissionOverrides\(/);
  assert.match(body, /roleTemplate !== currentRoleTemplate[\s\S]*ROLE_TEMPLATES\.includes[\s\S]*super_admin[\s\S]*isProtectedSuperAdmin/);
});
