import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  group('App Check production bootstrap contracts', () {
    late String bootstrap;
    late String config;
    late String mainDart;

    setUp(() {
      bootstrap = File('lib/core/firebase/app_check_bootstrap.dart').readAsStringSync();
      config = File('lib/core/firebase/app_check_config.dart').readAsStringSync();
      mainDart = File('lib/main.dart').readAsStringSync();
    });

    test('release web path uses reCAPTCHA Enterprise provider', () {
      final releaseSection = bootstrap.split('if (!AppCheckConfig.hasRecaptchaSiteKey)').last;
      expect(releaseSection, contains('ReCaptchaEnterpriseProvider'));
      expect(releaseSection, contains('AppCheckConfig.recaptchaSiteKey'));
      expect(releaseSection, isNot(contains('ReCaptchaV3Provider')));
      // debug key only appears in kDebugMode branch
      final debugBranch = bootstrap.split('if (kDebugMode)').length > 1
          ? bootstrap.split('if (kDebugMode)')[1].split('return;')[0]
          : '';
      expect(debugBranch, contains('localhost-debug-only'));
      expect(debugBranch, contains('ReCaptchaV3Provider'));
    });

    test('debug provider isolated to kDebugMode web only', () {
      expect(bootstrap, contains('if (kDebugMode)'));
      expect(bootstrap, contains('localhost-debug-only'));
      expect(bootstrap, contains('AndroidProvider.playIntegrity'));
      expect(bootstrap, contains('AppleProvider.deviceCheck'));
    });

    test('does not log App Check tokens', () {
      expect(bootstrap, isNot(contains('getToken(')));
      expect(bootstrap, isNot(contains('appCheckToken')));
      expect(config, isNot(contains('getToken(')));
    });

    test('RECAPTCHA_SITE_KEY comes from env or dart-define only', () {
      expect(config, contains('RECAPTCHA_SITE_KEY'));
      expect(config, contains('fromEnvironment'));
      expect(config, isNot(contains('6L'))); // no invented key prefix
      expect(bootstrap, contains('ReCaptchaEnterpriseProvider'));
      expect(bootstrap, isNot(contains('Register reCAPTCHA v3')));
    });

    test('main fails clearly on missing production config in release', () {
      expect(mainDart, contains('AppCheckConfigurationException'));
      expect(mainDart, contains('kReleaseMode'));
    });
  });
}
