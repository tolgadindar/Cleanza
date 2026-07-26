import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/crm/crm_permission_guard.dart';
import 'package:cleanza/core/crm/staff_permission_catalog.dart';
import 'package:cleanza/models/staff_model.dart';

StaffModel _agent({Map<String, bool>? scopes}) =>
    StaffModel.fromMap('agent-1', {
      'email': 'agent@test.cleanza.com.tr',
      'roleTemplate': 'customer_support_agent',
      'employmentStatus': 'active',
      'isActive': true,
      'canAccessCrm': true,
      'permissions': {
        for (final scope in StaffPermissionCatalog.scopes) scope: false,
        if (scopes != null) ...scopes,
      },
    });

void main() {
  test('customer support agent cannot manage staff without permission', () {
    final staff = _agent(
      scopes: {'crm.access': true, 'customers.read': true, 'jobs.read': true},
    );
    expect(CrmPermissionGuard.canManageStaff(staff), isFalse);
    expect(CrmPermissionGuard.canViewAccounting(staff), isFalse);
  });

  test('accounting permission does not imply provider suspension', () {
    final staff = _agent(
      scopes: {
        'crm.access': true,
        'accounting.review': true,
        'vouchers.manage': true,
      },
    );
    expect(CrmPermissionGuard.canViewAccounting(staff), isTrue);
    expect(staff.hasPermission('providers.suspend'), isFalse);
  });

  test('suspended staff loses CRM access through model gate', () {
    final staff = StaffModel.fromMap('agent-2', {
      'email': 'agent2@test.cleanza.com.tr',
      'roleTemplate': 'customer_support_agent',
      'employmentStatus': 'suspended',
      'isActive': false,
      'permissions': {'crm.access': true},
    });
    expect(staff.canAccessCrm, isFalse);
    expect(CrmPermissionGuard.sectionAllowed(staff, 'customers'), isFalse);
  });

  test('staff management section requires staff.read', () {
    final staff = _agent(scopes: {'staff.read': true, 'crm.access': true});
    expect(CrmPermissionGuard.sectionAllowed(staff, 'staffManagement'), isTrue);
    expect(CrmPermissionGuard.canManageStaff(staff), isTrue);
  });

  test('legacy admin without staff.read cannot open staff management', () {
    final admin = StaffModel.fromMap('admin-1', {
      'email': 'admin@test.cleanza.com.tr',
      'role': 'admin',
      'employmentStatus': 'active',
      'isActive': true,
      'canAccessCrm': true,
    });
    expect(CrmPermissionGuard.canManageStaff(admin), isFalse);
    expect(
      CrmPermissionGuard.sectionAllowed(admin, 'staffManagement'),
      isFalse,
    );
  });

  test(
    'protected owner uid can open staff management before bootstrap flag',
    () {
      final owner = StaffModel.fromMap(StaffModel.protectedSuperAdminUid, {
        'email': 'owner@test.cleanza.com.tr',
        'role': 'admin',
        'employmentStatus': 'active',
        'isActive': true,
        'canAccessCrm': true,
      });
      expect(owner.isProtectedSuperAdmin, isTrue);
      expect(
        CrmPermissionGuard.sectionAllowed(owner, 'staffManagement'),
        isTrue,
      );
    },
  );

  test('staff.create alone does not grant staff management nav', () {
    final staff = _agent(scopes: {'staff.create': true, 'crm.access': true});
    expect(CrmPermissionGuard.canManageStaff(staff), isFalse);
  });

  test('emergency invite requires explicit permission', () {
    final staff = _agent(
      scopes: {'crm.access': true, 'provider_map.read': true},
    );
    expect(CrmPermissionGuard.canEmergencyInvite(staff), isFalse);
    final dispatch = _agent(
      scopes: {'emergency.invite': true, 'crm.access': true},
    );
    expect(CrmPermissionGuard.canEmergencyInvite(dispatch), isTrue);
  });

  test('protected owner cannot be suspended through model identity', () {
    final owner = StaffModel.fromMap(StaffModel.protectedSuperAdminUid, {
      'email': 'tolgaadindaar3535@gmail.com',
      'roleTemplate': 'super_admin',
      'employmentStatus': 'active',
      'isActive': true,
      'isProtectedSuperAdmin': true,
      'canAccessCrm': true,
    });
    expect(owner.isProtectedSuperAdmin, isTrue);
    expect(owner.employmentStatus, 'active');
    expect(owner.canAccessCrm, isTrue);
  });
}
