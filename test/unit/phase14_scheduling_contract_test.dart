import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/crm/crm_permission_guard.dart';
import 'package:cleanza/models/staff_model.dart';

StaffModel _staff(Map<String, bool> scopes) => StaffModel(
  uid: 's1',
  email: 'ops@cleanza.com.tr',
  role: 'provider_operations_agent',
  roleTemplate: 'provider_operations_agent',
  isActive: true,
  permissions: StaffPermissions.fromMap(scopes),
  testRunId: 'run_a',
  environment: 'sandbox',
);

void main() {
  test('provider operations agent can view scheduling section', () {
    final staff = _staff({
      'crm.access': true,
      'jobs.read': true,
      'schedule.read': true,
    });
    expect(CrmPermissionGuard.canViewSchedule(staff), isTrue);
    expect(CrmPermissionGuard.sectionAllowed(staff, 'scheduling'), isTrue);
  });

  test('customer support without schedule scope cannot manage schedule', () {
    final staff = _staff({
      'crm.access': true,
      'jobs.read': true,
      'cases.read': true,
    });
    expect(CrmPermissionGuard.canManageSchedule(staff), isFalse);
    expect(CrmPermissionGuard.canActivateBackup(staff), isFalse);
  });
}
