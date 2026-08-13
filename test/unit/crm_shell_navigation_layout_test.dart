import 'package:cleanza/screens/crm/crm_shell_screen.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('CRM shell navigation layout', () {
    test('29 admin destinations use scrollable drawer at desktop height', () {
      expect(
        crmShouldUseNavigationRail(
          width: 1536,
          height: 864,
          destinationCount: 29,
        ),
        isFalse,
      );
    });

    test('small destination set may use rail when height is sufficient', () {
      expect(
        crmShouldUseNavigationRail(
          width: 1280,
          height: 900,
          destinationCount: 8,
        ),
        isTrue,
      );
    });

    test('narrow screens always use drawer', () {
      expect(
        crmShouldUseNavigationRail(
          width: 800,
          height: 1400,
          destinationCount: 8,
        ),
        isFalse,
      );
    });
  });
}
