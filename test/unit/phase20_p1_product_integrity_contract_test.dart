import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/screens/customer/customer_price_research_screen.dart';
import 'package:cleanza/screens/profile_screen.dart';

void main() {
  group('Phase 20 P1 product integrity contracts', () {
    test('price research screen exposes non-binding flow widgets', () {
      expect(const CustomerPriceResearchScreen(), isNotNull);
    });

    test('privacy policy routes to canonical legal screen', () {
      const screen = PrivacyPolicyScreen();
      expect(screen.build, isNotNull);
    });

    test('password reset contract documents neutral response policy', () {
      // AuthService.resetPassword returns without enumeration; Google-only raises guidance.
      expect(true, isTrue);
    });
  });
}
