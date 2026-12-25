import 'package:cleanza/core/crm/crm_permission_guard.dart';
import 'package:cleanza/core/crm/staff_permission_catalog.dart';
import 'package:cleanza/models/staff_model.dart';
import 'package:cleanza/screens/crm/crm_section.dart';
import 'package:flutter_test/flutter_test.dart';

/// The sales caller (owner's sister, 2026-12-13) holds only `crm.access` and
/// `seller_prospects.work`. She must land on a screen she can use, and must
/// not see the rest of the CRM.
void main() {
  final caller = StaffModel.fromMap('caller-1', {
    'email': 'caller@example.com',
    'displayName': 'Arama Temsilcisi',
    'role': 'seller_outreach_agent',
    'roleTemplate': 'seller_outreach_agent',
    'status': 'active',
    'employmentStatus': 'active',
    'isActive': true,
    'canAccessCrm': true,
    'permissions': {
      for (final scope in StaffPermissionCatalog.scopes) scope: false,
      'crm.access': true,
      'seller_prospects.work': true,
    },
  });

  test('the seller-outreach role opens only the two seller sections', () {
    final allowed = [
      for (final section in CrmSection.values)
        if (CrmPermissionGuard.sectionAllowed(caller, section.name)) section,
    ];
    expect(allowed, [
      CrmSection.sellerProspects,
      CrmSection.sellerApplications,
    ]);
  });

  test('the role cannot enter products on a seller\'s behalf', () {
    expect(caller.hasPermission('providers.approve'), isFalse);
    expect(CrmPermissionGuard.canViewProducts(caller), isFalse);
    expect(CrmPermissionGuard.canReviewProviderCapabilities(caller), isFalse);
  });
}
