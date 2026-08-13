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
    expect(bootstrap, contains('isLocalWebDebugHost()'));
    expect(bootstrap, contains('kDebugMode'));
    expect(bootstrap, contains('AppCheckConfigurationException'));
    expect(bootstrap, contains('AppCheckConfig.recaptchaSiteKey'));
    expect(webDart, contains('isLocalWebDebugHost()'));

    final mainDart = File('lib/main.dart').readAsStringSync();
    expect(mainDart, contains('enableLocalWebAppCheckDebugToken()'));
    final mainBody = mainDart.split('void main() async {').last;
    expect(
      mainBody.indexOf('enableLocalWebAppCheckDebugToken()'),
      lessThan(mainBody.indexOf('Firebase.initializeApp')),
    );

    final setupHtml = File('web/app_check_local_setup.html').readAsStringSync();
    expect(setupHtml, contains('cleanza_app_check_debug_token'));
    expect(setupHtml, isNot(matches(RegExp(r'[0-9a-f]{8}-[0-9a-f]{4}-4'))));

    expect(bootstrap, contains('AndroidProvider.playIntegrity'));
  });
}
