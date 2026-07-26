import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/crm/crm_permission_guard.dart';
import 'package:cleanza/core/crm/staff_permission_catalog.dart';
import 'package:cleanza/models/staff_model.dart';

StaffModel _staff({
  required Map<String, bool> scopes,
  String role = 'customer_support_agent',
}) {
  final permissions = StaffPermissions.fromMap(scopes);
  return StaffModel(
    uid: 'agent_1',
    email: 'agent@cleanza.com.tr',
    role: role,
    roleTemplate: role,
    isActive: true,
    permissions: permissions,
    testRunId: 'run_a',
    environment: 'sandbox',
  );
}

void main() {
  test('customer support agent sees permitted CRM sections only', () {
    final staff = _staff(
      scopes: {
        'crm.access': true,
        'dashboard.read': true,
        'customers.read': true,
        'cases.read': true,
        'tasks.read': true,
      },
    );
    expect(CrmPermissionGuard.sectionAllowed(staff, 'supportCases'), isTrue);
    expect(CrmPermissionGuard.sectionAllowed(staff, 'accounting'), isFalse);
    expect(CrmPermissionGuard.sectionAllowed(staff, 'supervisor'), isFalse);
  });

  test(
    'accounting agent cannot access provider suspension sections by default',
    () {
      final staff = _staff(
        role: 'accounting_agent',
        scopes: {
          'crm.access': true,
          'payments.read_masked': true,
          'accounting.review': true,
        },
      );
      expect(CrmPermissionGuard.canDisputes(staff), isFalse);
      expect(CrmPermissionGuard.canViewAccounting(staff), isTrue);
      expect(CrmPermissionGuard.sectionAllowed(staff, 'providers'), isFalse);
    },
  );

  test('permission catalog includes case and task scopes', () {
    expect(StaffPermissionCatalog.scopes, contains('cases.read'));
    expect(StaffPermissionCatalog.scopes, contains('tasks.complete'));
    expect(StaffPermissionCatalog.scopes, contains('supervisor.manage'));
  });

  test('staff model preserves Turkish identity fields without fabrication', () {
    final staff = StaffModel.fromMap('u1', {
      'corporateEmail': 'agent@cleanza.com.tr',
      'roleTemplate': 'customer_support_agent',
      'employmentStatus': 'active',
      'isTestData': true,
      'testRunId': 'run_a',
      'permissions': {'cases.read': true},
    });
    expect(staff.testRunId, 'run_a');
    expect(staff.environment, 'sandbox');
    expect(staff.hasPermission('cases.read'), isTrue);
  });
}
