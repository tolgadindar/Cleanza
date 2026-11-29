import 'package:cleanza/core/analytics/install_referrer_service.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  group('parse', () {
    test('usta campaign asks for the provider application', () {
      final r = InstallReferrerService.parse(
        'utm_source=meta&utm_medium=paid&utm_campaign=usta_android_izmir',
      );
      expect(r.intent, InstallIntent.provider);
      expect(r.params['utm_source'], 'meta');
      expect(r.params['utm_campaign'], 'usta_android_izmir');
    });

    test('musteri campaign asks for the customer flow (also via content)', () {
      expect(
        InstallReferrerService.parse('utm_campaign=musteri_android').intent,
        InstallIntent.customer,
      );
      expect(
        InstallReferrerService.parse('utm_source=meta&utm_content=musteri_a').intent,
        InstallIntent.customer,
      );
    });

    test('known params without a hint keep attribution but no routing', () {
      final r = InstallReferrerService.parse('utm_source=meta&utm_campaign=genel');
      expect(r.intent, InstallIntent.none);
      expect(r.params.keys, containsAll(['utm_source', 'utm_campaign']));
    });

    test('organic installs, empty and malformed values do nothing', () {
      expect(InstallReferrerService.parse(null).intent, InstallIntent.none);
      expect(InstallReferrerService.parse('').params, isEmpty);
      expect(
        InstallReferrerService.parse('utm_medium=organic').intent,
        InstallIntent.none,
      );
      expect(
        InstallReferrerService.parse('gclid=abc&foo=bar').params,
        isEmpty,
      );
    });
  });

  group('initialize', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
      InstallReferrerService.debugSetSessionIntent(InstallIntent.none);
    });

    test('first launch routes once; a second launch never routes again', () async {
      await InstallReferrerService.initialize(
        fetchReferrer: () async => 'utm_source=meta&utm_campaign=usta_android',
      );
      expect(InstallReferrerService.sessionIntent, InstallIntent.provider);

      // Simulated next cold start: in-memory state resets, prefs persist.
      InstallReferrerService.debugSetSessionIntent(InstallIntent.none);
      await InstallReferrerService.initialize(
        fetchReferrer: () async => 'utm_source=meta&utm_campaign=usta_android',
      );
      expect(InstallReferrerService.sessionIntent, InstallIntent.none);
    });

    test('a failing or slow Play service never throws or blocks routing', () async {
      await InstallReferrerService.initialize(
        fetchReferrer: () async => throw StateError('no play service'),
      );
      expect(InstallReferrerService.sessionIntent, InstallIntent.none);

      SharedPreferences.setMockInitialValues({});
      await InstallReferrerService.initialize(
        timeout: const Duration(milliseconds: 50),
        fetchReferrer: () =>
            Future.delayed(const Duration(seconds: 2), () => 'utm_campaign=usta'),
      );
      expect(InstallReferrerService.sessionIntent, InstallIntent.none);
    });
  });
}
