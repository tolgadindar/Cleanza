import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/auth/google_web_auth_config.dart';
import 'package:cleanza/core/super_test/super_test_constants.dart';
import 'package:cleanza/core/test_accounts/test_account_constants.dart';
import 'package:cleanza/firebase_options.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('Google / Firebase web auth configuration', () {
    test('uses cleanza-d4662 project and authDomain', () {
      expect(DefaultFirebaseOptions.web.projectId, 'cleanza-d4662');
      expect(
        DefaultFirebaseOptions.web.authDomain,
        GoogleWebAuthConfig.authDomain,
      );
      expect(
        DefaultFirebaseOptions.web.authDomain,
        'cleanza-d4662.firebaseapp.com',
      );
    });

    test('web OAuth client id matches index.html meta tag', () {
      final html = File('web/index.html').readAsStringSync();
      expect(html, contains(GoogleWebAuthConfig.webClientId));
      expect(
        html,
        contains(
          'name="google-signin-client_id" content="${GoogleWebAuthConfig.webClientId}"',
        ),
      );
    });

    test('canonical local origin is localhost:5000 not 127.0.0.1', () {
      expect(GoogleWebAuthConfig.canonicalLocalOrigin, 'http://localhost:5000');
      expect(
        GoogleWebAuthConfig.fallbackLoopbackOrigin,
        'http://127.0.0.1:5000',
      );
      expect(
        GoogleWebAuthConfig.requiredAuthorizedJavaScriptOrigins,
        containsAll(const ['http://localhost:5000', 'http://127.0.0.1:5000']),
      );
    });

    test('Firebase auth handler URI is preserved', () {
      expect(
        GoogleWebAuthConfig.authHandlerUri,
        'https://cleanza-d4662.firebaseapp.com/__/auth/handler',
      );
    });

    test('Firebase authorized domains are host-only (no scheme/port)', () {
      for (final domain
          in GoogleWebAuthConfig.requiredFirebaseAuthorizedDomains) {
        expect(domain, isNot(contains('://')));
        expect(domain, isNot(contains(':')));
      }
      expect(
        GoogleWebAuthConfig.requiredFirebaseAuthorizedDomains,
        containsAll(const [
          'localhost',
          '127.0.0.1',
          'cleanza-d4662.firebaseapp.com',
        ]),
      );
    });
  });

  group('cleanza.ps1 runtime origin', () {
    test('binds and opens localhost:5000', () {
      final script = File('tool/cleanza.ps1').readAsStringSync();
      expect(script, contains("\$AppHost = 'localhost'"));
      expect(script, contains('--web-hostname=localhost'));
      expect(script, isNot(contains('--web-hostname=127.0.0.1')));
      expect(script, contains("\$AppUrl = \"http://\${AppHost}:\${Port}\""));
    });
  });

  group('email/password Super Test constants preserved', () {
    test('Super Test email stays in constants; password is not stored there', () {
      final superTestSource = File(
        'lib/core/super_test/super_test_constants.dart',
      ).readAsStringSync();
      expect(superTestSource, contains('cleanza.supertest@cleanza.com.tr'));
      expect(superTestSource, isNot(contains('CleanzaTest123!')));

      // Debug-only getter in TestAccountConstants remains usable in tests.
      expect(TestAccountConstants.password, 'CleanzaTest123!');
      expect(TestAccountConstants.superTestEmail, SuperTestConstants.email);
    });
  });
}
