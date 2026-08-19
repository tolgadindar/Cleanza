import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Phase 18 launch analytics privacy contract', () {
    late String analytics;
    late String auth;
    late String firestore;

    setUpAll(() {
      analytics = File('lib/services/analytics_service.dart').readAsStringSync();
      auth = File('lib/services/auth_service.dart').readAsStringSync();
      firestore = File('lib/services/firestore_service.dart').readAsStringSync();
    });

    test('collection is fail-closed until explicit analytics consent', () {
      expect(analytics, contains('preferences.hasDecided && preferences.analyticsEnabled'));
      expect(analytics, contains('setAnalyticsCollectionEnabled(enabled)'));
    });

    test('conversion events are wired only after successful domain actions', () {
      expect(auth, contains('AnalyticsService.instance.logSignUp'));
      expect(auth, contains('AnalyticsService.instance.logLogin'));
      expect(firestore, contains('AnalyticsService.instance.logJobCreated'));
      expect(firestore, contains('AnalyticsService.instance.logJobOfferSubmitted'));
    });

    test('analytics payload does not contain direct identifiers or exact offer amount', () {
      expect(analytics, isNot(contains("'job_id'")));
      expect(analytics, isNot(contains("'phone'")));
      expect(analytics, isNot(contains("'email'")));
      expect(analytics, isNot(contains("'offer_amount'")));
      expect(analytics, contains("'amount_band'"));
      expect(analytics, isNot(contains('setUserId(String userId)')));
    });
  });
}
