import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:cleanza/core/analytics/attribution_capture_service.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  group('AttributionCaptureService', () {
    test('read returns null when nothing was ever captured', () async {
      final result = await AttributionCaptureService.read();
      expect(result, isNull);
    });

    // Both capture and read are deliberately web-only (kIsWeb-gated) — attribution
    // only exists via a landing URL's query string, which is a web concept (see
    // the class doc). In flutter_test's VM target kIsWeb is false, so read()
    // returns null even with data in storage; that is the intended behavior,
    // not a gap. The storage round-trip itself is exercised live in the
    // browser (see session verification notes), not here.
    test('read is a no-op off the web even if storage has stale data', () async {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(
        'cleanza_attribution_v1',
        '{"utm_source":"google","utm_campaign":"customer_launch","funnel":"customer","capturedAt":"2026-09-28T00:00:00.000","landingPath":"/"}',
      );

      final result = await AttributionCaptureService.read();
      expect(result, isNull);
    });
  });
}
