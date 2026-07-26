import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/crm/crm_permission_guard.dart';
import 'package:cleanza/core/crm/staff_permission_catalog.dart';
import 'package:cleanza/models/staff_model.dart';

StaffModel _staff(Map<String, bool> scopes) => StaffModel(
  uid: 's1',
  email: 'pricing@cleanza.com.tr',
  role: 'operations_manager',
  roleTemplate: 'operations_manager',
  isActive: true,
  permissions: StaffPermissions.fromMap(scopes),
  testRunId: 'run1',
  environment: 'sandbox',
);

void main() {
  test('pricing read allowed for pricing scope', () {
    final perms = StaffPermissionCatalog.emptyPermissions();
    perms['pricing.read'] = true;
    perms['crm.access'] = true;
    expect(CrmPermissionGuard.canPricingRead(_staff(perms)), isTrue);
  });

  test('support agent cannot manage campaigns', () {
    final perms = StaffPermissionCatalog.emptyPermissions();
    perms['crm.access'] = true;
    perms['cases.read'] = true;
    expect(CrmPermissionGuard.canCampaignsManage(_staff(perms)), isFalse);
  });
}
