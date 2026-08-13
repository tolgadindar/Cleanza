import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  group('customer path CRM probe separation', () {
    test('auth wrapper skips staff resolution provider on non-CRM routes', () {
      final source = File('lib/screens/auth_wrapper.dart').readAsStringSync();
      expect(source, contains('_buildNonCrmAuthenticatedHome'));
      expect(source, contains('if (!AppRoutes.isCrmRoute(requestedRoute))'));
      expect(source, contains("readSource: 'skipped'"));
    });

    test('account settings does not watch crmStaffAccessProvider', () {
      final source = File(
        'lib/screens/account_settings_screen.dart',
      ).readAsStringSync();
      expect(source, isNot(contains('crmStaffAccessProvider')));
    });

    test('resolveAccess does not invoke runDiagnostics', () {
      final source = File(
        'lib/core/crm/crm_staff_access.dart',
      ).readAsStringSync();
      final resolveBlock = source
          .split('static Future<CrmStaffAccessResult> resolveAccess')[1]
          .split('static String _denyReason')[0];
      expect(resolveBlock, isNot(contains('runDiagnostics')));
      expect(resolveBlock, isNot(contains('_probeStaffCollection')));
      expect(resolveBlock, isNot(contains('_queryByEmail')));
    });

    test('main skips initializeRecaptchaConfig on localhost debug', () {
      final source = File('lib/main.dart').readAsStringSync();
      expect(source, contains('isLocalWebDebugHost()'));
      expect(source, contains('!(kDebugMode && isLocalWebDebugHost())'));
    });
  });
}
