import 'package:cleanza/core/routing/app_host_context.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('AppHostContext hostname resolution', () {
    test('customer production hosts are exact and deterministic', () {
      expect(AppHostContext.isCustomerOnlyHostname('cleanza.com.tr'), isTrue);
      expect(
        AppHostContext.isCustomerOnlyHostname('www.cleanza.com.tr'),
        isTrue,
      );
      expect(
        AppHostContext.isCustomerOnlyHostname('fakecleanza.com.tr'),
        isFalse,
      );
    });

    test('provider production host is exact and deterministic', () {
      expect(
        AppHostContext.isProviderOnlyHostname('cleanza-app-35ca2.web.app'),
        isTrue,
      );
      expect(
        AppHostContext.isProviderOnlyHostname(
          'cleanza-app-35ca2.web.app.attacker.example',
        ),
        isFalse,
      );
    });

    test('customer web app addresses keep the full login choice', () {
      // Ustas and staff also sign in there, on the old and the new address.
      for (final host in ['cleanza-d4662.web.app', 'app.cleanza.com.tr']) {
        expect(AppHostContext.isCustomerOnlyHostname(host), isFalse);
        expect(AppHostContext.isProviderOnlyHostname(host), isFalse);
      }
    });

    test('localhost remains unified development fallback', () {
      expect(AppHostContext.isCustomerOnlyHostname('localhost'), isFalse);
      expect(AppHostContext.isProviderOnlyHostname('localhost'), isFalse);
    });
  });
}
