import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('localhost App Check debug bootstrap reads localStorage key only', () {
    final html = File('web/index.html').readAsStringSync();
    final webDart = File(
      'lib/core/firebase/app_check_debug_web.dart',
    ).readAsStringSync();
    final bootstrap = File(
      'lib/core/firebase/app_check_bootstrap.dart',
    ).readAsStringSync();

    expect(html, contains('cleanza_app_check_debug_token'));
    expect(html, isNot(contains('FIREBASE_APPCHECK_DEBUG_TOKEN = true')));
    expect(html, contains("host === 'localhost'"));
    expect(html, contains("host === '127.0.0.1'"));
    expect(
      html.indexOf('cleanza_app_check_debug_token'),
      lessThan(html.indexOf('flutter_bootstrap.js')),
    );

    expect(webDart, contains('cleanza_app_check_debug_token'));
    expect(webDart, contains('FIREBASE_APPCHECK_DEBUG_TOKEN'));
    expect(webDart, isNot(contains('true.toJS')));

    expect(bootstrap, contains('enableLocalWebAppCheckDebugToken()'));
    expect(bootstrap, contains('kDebugMode'));
    expect(bootstrap, contains('AppCheckConfigurationException'));
    expect(bootstrap, contains('AppCheckConfig.recaptchaSiteKey'));
    expect(bootstrap, contains('AndroidProvider.playIntegrity'));
  });
}
