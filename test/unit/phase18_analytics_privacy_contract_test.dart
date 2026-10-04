import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Phase 18 launch analytics privacy contract', () {
    late String analytics;
    late String auth;
    late String firestore;
    late String metaBridgeWeb;
    late String webIndex;

    setUpAll(() {
      analytics = File(
        'lib/services/analytics_service.dart',
      ).readAsStringSync();
      auth = File('lib/services/auth_service.dart').readAsStringSync();
      firestore = File(
        'lib/services/firestore_service.dart',
      ).readAsStringSync();
      metaBridgeWeb = File(
        'lib/services/meta_conversion_bridge_web.dart',
      ).readAsStringSync();
      webIndex = File('web/index.html').readAsStringSync();
    });

    test('collection is fail-closed until explicit analytics consent', () {
      expect(
        analytics,
        contains('preferences.hasDecided && preferences.analyticsEnabled'),
      );
      expect(analytics, contains('setAnalyticsCollectionEnabled(enabled)'));
      expect(analytics, contains('ensureMetaPixelInitialized()'));
      expect(metaBridgeWeb, contains("@JS('cleanzaMetaInitialize')"));
      expect(webIndex, contains('window.cleanzaMetaInitialize'));
    });

    test(
      'conversion events are wired only after successful domain actions',
      () {
        expect(auth, contains('AnalyticsService.instance.logSignUp'));
        expect(auth, contains('AnalyticsService.instance.logLogin'));
        expect(auth, contains("logSignUp('google'"));
        expect(auth, contains("logSignUp('apple'"));
        expect(auth, contains('TestAccountConstants.isMatrixEmail'));
        expect(firestore, contains('AnalyticsService.instance.logJobCreated'));
        expect(
          firestore,
          contains('AnalyticsService.instance.logJobOfferSubmitted'),
        );
        expect(analytics, contains('trackMetaJobCreated'));
        expect(metaBridgeWeb, contains("@JS('cleanzaMetaJobCreated')"));
        expect(webIndex, contains("fbq('track', 'Lead', payload)"));
        expect(webIndex, contains("fbq('trackCustom', 'JobCreated', payload)"));
      },
    );

    test(
      'analytics payload does not contain direct identifiers or exact offer amount',
      () {
        expect(analytics, isNot(contains("'job_id'")));
        expect(analytics, isNot(contains("'phone'")));
        expect(analytics, isNot(contains("'email'")));
        expect(analytics, isNot(contains("'offer_amount'")));
        expect(analytics, contains("'amount_band'"));
        expect(analytics, isNot(contains('setUserId(String userId)')));
      },
    );
  });
}
