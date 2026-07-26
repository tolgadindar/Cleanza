import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/crm/crm_permission_guard.dart';
import 'package:cleanza/core/crm/staff_permission_catalog.dart';
import 'package:cleanza/models/staff_model.dart';

StaffModel _staff(Map<String, bool> scopes) => StaffModel(
  uid: 's1',
  email: 'quality@cleanza.com.tr',
  role: 'quality_control_agent',
  roleTemplate: 'quality_control_agent',
  isActive: true,
  permissions: StaffPermissions.fromMap(scopes),
  testRunId: 'run1',
  environment: 'sandbox',
);

void main() {
  test('quality agent can read provider quality workspace', () {
    final perms = StaffPermissionCatalog.emptyPermissions();
    perms['provider_quality.read'] = true;
    perms['crm.access'] = true;
    expect(CrmPermissionGuard.canProviderQualityRead(_staff(perms)), isTrue);
  });

  test('customer support cannot restrict providers without scope', () {
    final perms = StaffPermissionCatalog.emptyPermissions();
    perms['crm.access'] = true;
    perms['cases.read'] = true;
    expect(
      CrmPermissionGuard.canProviderQualityRestrict(_staff(perms)),
      isFalse,
    );
  });
}
