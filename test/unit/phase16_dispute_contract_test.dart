import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/crm/crm_permission_guard.dart';
import 'package:cleanza/core/crm/staff_permission_catalog.dart';
import 'package:cleanza/models/staff_model.dart';

StaffModel _staff(Map<String, bool> scopes) => StaffModel(
  uid: 's1',
  email: 'dispute@cleanza.com.tr',
  role: 'dispute_agent',
  roleTemplate: 'dispute_agent',
  isActive: true,
  permissions: StaffPermissions.fromMap(scopes),
  testRunId: 'run1',
  environment: 'sandbox',
);

void main() {
  test('dispute agent can read disputes workspace', () {
    final perms = StaffPermissionCatalog.emptyPermissions();
    perms['disputes.read'] = true;
    perms['crm.access'] = true;
    expect(CrmPermissionGuard.canDisputesRead(_staff(perms)), isTrue);
  });

  test('customer support cannot approve refunds without scope', () {
    final perms = StaffPermissionCatalog.emptyPermissions();
    perms['crm.access'] = true;
    perms['cases.read'] = true;
    expect(CrmPermissionGuard.canRefundApprove(_staff(perms)), isFalse);
  });
}
