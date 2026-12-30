import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Web P2 Step 3 security header contracts', () {
    late String firebaseJson;
    late String indexHtml;
    late String adminAccess;

    setUp(() {
      firebaseJson = File('firebase.json').readAsStringSync();
      indexHtml = File('web/index.html').readAsStringSync();
      adminAccess = File('web-admin/lib/adminAccess.ts').readAsStringSync();
    });

    test('firebase.json app and admin targets define security headers', () {
      final config = jsonDecode(firebaseJson) as Map<String, dynamic>;
      final hosting = config['hosting'] as List<dynamic>;
      final app = hosting.firstWhere((h) => (h as Map)['target'] == 'app') as Map;
      final admin = hosting.firstWhere((h) => (h as Map)['target'] == 'admin') as Map;

      final appHeaders = jsonEncode(app['headers']);
      expect(appHeaders, contains('X-Content-Type-Options'));
      expect(appHeaders, contains('Referrer-Policy'));
      expect(appHeaders, contains('Permissions-Policy'));
      expect(appHeaders, contains('X-Frame-Options'));

      final adminHeaders = jsonEncode(admin['headers']);
      // "Konumumu kullan" runs on both; the landing site asks for nothing.
      expect(appHeaders, contains('geolocation=(self)'));
      expect(adminHeaders, contains('geolocation=(self)'));
      expect(adminHeaders, contains('X-Robots-Tag'));
      expect(adminHeaders, contains('noindex'));
      expect(adminHeaders, contains('DENY'));
    });

    test('Flutter index bootstraps admin CRM and localhost-only App Check debug', () {
      expect(indexHtml, contains('admin.cleanza.com.tr'));
      expect(indexHtml, contains('#/crm/dashboard'));
      expect(indexHtml, contains('Content-Security-Policy'));
      expect(indexHtml, contains('unsafe-eval'));
      expect(indexHtml, contains('wasm-unsafe-eval'));
      expect(indexHtml, contains("host === 'localhost'"));
    });

    test('legacy web-admin test tools nav disabled', () {
      expect(adminAccess, contains('canShowTestToolsNav'));
      expect(adminAccess, contains('return false'));
    });

    test('firebase hosting does not reference legacy web-app or web-admin', () {
      expect(firebaseJson, isNot(contains('web-app')));
      expect(firebaseJson, isNot(contains('web-admin')));
      // All three hosting targets serve the same build/web output (the old
      // per-site web-landing/web-app/web-admin folders no longer exist).
      expect(firebaseJson, contains('build/web'));
      for (final target in ['landing', 'app', 'admin']) {
        expect(firebaseJson, contains('"target": "$target"'), reason: target);
      }
    });
  });
}
