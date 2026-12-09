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

    // --- Consent gate (Hukuk 2026-12-04): no device storage before opt-in ---
    final landing = Uri.parse(
      'https://www.cleanza.com.tr/?utm_source=meta&utm_campaign=x&fbclid=F&gclid=G',
    );

    test('captureForUri stores NOTHING when no cookie decision exists', () async {
      final outcome = await AttributionCaptureService.captureForUri(
        landing,
        funnel: 'customer',
      );
      expect(outcome, isNull);
      final prefs = await SharedPreferences.getInstance();
      expect(prefs.getString('cleanza_attribution_v1'), isNull);
    });

    test('captureForUri stores NOTHING when analytics was declined', () async {
      SharedPreferences.setMockInitialValues({
        'cleanza_cookie_analytics': false,
        'cleanza_cookie_decided': true,
      });
      final outcome = await AttributionCaptureService.captureForUri(
        landing,
        funnel: 'customer',
      );
      expect(outcome, isNull);
      final prefs = await SharedPreferences.getInstance();
      expect(prefs.getString('cleanza_attribution_v1'), isNull);
    });

    test('captureForUri stores the record once analytics was accepted', () async {
      SharedPreferences.setMockInitialValues({
        'cleanza_cookie_analytics': true,
        'cleanza_cookie_decided': true,
      });
      final outcome = await AttributionCaptureService.captureForUri(
        landing,
        funnel: 'customer',
      );
      expect(outcome, isTrue);
      final prefs = await SharedPreferences.getInstance();
      expect(prefs.getString('cleanza_attribution_v1'), contains('utm_source'));
    });

    test('utmFromUri keeps utm_* only — never gclid/fbclid — and stores nothing', () async {
      final utm = AttributionCaptureService.utmFromUri(landing, funnel: 'customer');
      expect(utm, {
        'utm_source': 'meta',
        'utm_campaign': 'x',
        'funnel': 'customer',
      });
      expect(
        AttributionCaptureService.utmFromUri(
          Uri.parse('https://www.cleanza.com.tr/?fbclid=F'),
          funnel: 'customer',
        ),
        isNull,
      );
      final prefs = await SharedPreferences.getInstance();
      expect(prefs.getKeys(), isEmpty);
    });
  });
}
