import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/crm/crm_staff_environment.dart';
import 'package:cleanza/models/staff_model.dart';

void main() {
  group('Emergency dispatch contract', () {
    test(
      'live staff does not expose sandbox testRunId in environment helper',
      () {
        final staff = StaffModel(
          uid: 'live-ops',
          email: 'live@cleanza.test',
          displayName: 'Live Ops',
          role: 'super_admin',
          environment: 'live',
          testRunId: 'hidden-run',
          isActive: true,
          explicitCanAccessCrm: true,
          permissions: StaffPermissions(
            scopes: const {'provider_map.read': true},
          ),
        );
        expect(CrmStaffEnvironment.environmentFor(staff), 'live');
        expect(CrmStaffEnvironment.isSandbox(staff), isFalse);
      },
    );

    test('sandbox staff auto-resolves testRunId from session context', () {
      final staff = StaffModel(
        uid: 'sbx-ops',
        email: 'sbx@cleanza.test',
        displayName: 'Sandbox Ops',
        role: 'super_admin',
        environment: 'sandbox',
        testRunId: 'AeZFpUZSoFhXpJxG0pWG',
        isActive: true,
        explicitCanAccessCrm: true,
        permissions: StaffPermissions(
          scopes: const {'provider_map.read': true},
        ),
      );
      expect(CrmStaffEnvironment.testRunIdFor(staff), 'AeZFpUZSoFhXpJxG0pWG');
    });
  });
}
