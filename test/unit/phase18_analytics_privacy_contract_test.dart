import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Returns the brace-matched body of the first `$methodName()` found in
/// [source], so assertions about statement order inside one method can't be
/// fooled by an unrelated match elsewhere in the file.
String _methodBody(String source, String methodName) {
  final nameIdx = source.indexOf('$methodName()');
  expect(nameIdx, greaterThan(-1), reason: '$methodName not found');
  final braceStart = source.indexOf('{', nameIdx);
  var depth = 0;
  var i = braceStart;
  for (; i < source.length; i++) {
    if (source[i] == '{') depth++;
    if (source[i] == '}') {
      depth--;
      if (depth == 0) break;
    }
  }
  return source.substring(braceStart, i + 1);
}

void main() {
  group('Phase 18 launch analytics privacy contract', () {
    late String analytics;
    late String auth;
    late String firestore;
    late String metaBridgeWeb;
    late String googleAdsBridgeWeb;
    late String ga4BridgeWeb;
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
      googleAdsBridgeWeb = File(
        'lib/services/google_ads_conversion_bridge_web.dart',
      ).readAsStringSync();
      ga4BridgeWeb = File(
        'lib/services/ga4_bridge_web.dart',
      ).readAsStringSync();
      webIndex = File('web/index.html').readAsStringSync();
    });

    test('collection is fail-closed until explicit analytics consent', () {
      expect(analytics, contains('preferences.hasDecided &&'));
      expect(analytics, contains('preferences.analyticsEnabled &&'));
      expect(analytics, contains('setAnalyticsCollectionEnabled(enabled)'));
      expect(analytics, contains('ensureMetaPixelInitialized()'));
      expect(metaBridgeWeb, contains("@JS('cleanzaMetaInitialize')"));
      expect(webIndex, contains('window.cleanzaMetaInitialize'));
    });

    test('sandbox/QA accounts (Super Test + TEST_ACTORS.md roster) never count '
        'toward real GA4/Meta conversion numbers, even if they consented', () {
      expect(analytics, contains('!_isSandboxAccount()'));
      expect(analytics, contains('TestAccountConstants.isMatrixEmail'));
      expect(analytics, contains('SuperTestConstants.isSuperTestEmail'));
      expect(analytics, contains("startsWith('release.')"));
      expect(analytics, contains("endsWith('.test@cleanza.com.tr')"));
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
        expect(
          webIndex,
          contains("fbq('track', 'Lead', payload, { eventID: eventId })"),
        );
        expect(
          webIndex,
          contains(
            "fbq('trackCustom', 'JobCreated', payload, { eventID: eventId })",
          ),
        );
      },
    );

    test(
      'Google Ads conversion tag fires at the same real actions as Meta\'s '
      'Lead event (job created, provider lead), consent-gated the same way',
      () {
        expect(analytics, contains('ensureGoogleAdsTagInitialized()'));
        expect(
          analytics,
          contains("trackGoogleAdsConversion(_googleAdsLeadConversionLabel)"),
        );
        expect(googleAdsBridgeWeb, contains("@JS('cleanzaGoogleAdsInitialize')"));
        expect(googleAdsBridgeWeb, contains("@JS('cleanzaGoogleAdsConversion')"));
        expect(webIndex, contains('window.cleanzaGoogleAdsInitialize'));
        expect(webIndex, contains('window.cleanzaGoogleAdsConversion'));

        final providerLeadBody = _methodBody(
          analytics,
          'logProviderLeadSubmitted',
        );
        expect(providerLeadBody, contains('trackGoogleAdsConversion'));
      },
    );

    test(
      'GA4 is loaded directly (bypassing Firebase Analytics\' broken dynamic '
      'measurementId lookup, root-caused 2026-11-01: the project\'s '
      'Integrations > Google Analytics link returns an empty webConfig, so '
      'firebase_analytics\' own gtag.js boots with id=undefined and silently '
      'drops every event) and mirrors every real _analytics.logEvent call, '
      'consent-gated the same way as Meta/Google Ads',
      () {
        expect(analytics, contains('ensureGa4Initialized()'));
        expect(ga4BridgeWeb, contains("@JS('cleanzaGa4Initialize')"));
        expect(ga4BridgeWeb, contains("@JS('cleanzaGa4LogEvent')"));
        expect(webIndex, contains('window.cleanzaGa4Initialize'));
        expect(webIndex, contains('window.cleanzaGa4LogEvent'));

        // Every direct _analytics.logEvent(name: '<x>', ...) call site must
        // have a matching trackGa4Event('<x>', ...) call, so the reliable
        // path carries exactly the same event stream Firebase was supposed
        // to send — not just the logEvent() wrapper used by most events.
        for (final eventName in [
          'sign_up',
          'job_created',
          'provider_lead_submitted',
          'provider_whatsapp_tapped',
        ]) {
          expect(
            analytics,
            contains("trackGa4Event('$eventName'"),
            reason: '$eventName is logged directly via _analytics.logEvent '
                'but has no matching trackGa4Event call',
          );
        }
        expect(analytics, contains("trackGa4Event(name, parameters"));
        expect(analytics, contains("trackGa4Event('screen_view'"));
      },
    );

    test('JobCreated/CompleteRegistration/Lead are corroborated server-side '
        '(Conversions API) using the same browser event_id, not sent twice '
        'independently', () {
      expect(analytics, contains('_sendMetaServerEvent'));
      expect(analytics, contains("httpsCallable('trackMetaServerEvent')"));
      expect(metaBridgeWeb, contains("@JS('cleanzaMetaGetFbCookies')"));
      expect(webIndex, contains('window.cleanzaMetaGetFbCookies'));
      expect(webIndex, contains('generateMetaEventId'));
    });

    test(
      'landing-view "once" guards latch only after collection is actually '
      'permitted — the CRM conversion-analysis funnel showed an all-zero '
      'customer/provider funnel on 2026-10-31 partly because the guard used '
      'to flip to true before the cookie-consent check ran, so a landing '
      'build that happened before the visitor decided on the cookie banner '
      '(the common case, since the banner appears on the very same frame) '
      'permanently discarded that session\'s first funnel event',
      () {
        final customerBody = _methodBody(
          analytics,
          'logCustomerLandingViewOnce',
        );
        expect(customerBody, contains('_canCollect()'));
        expect(
          customerBody.indexOf('_canCollect()'),
          lessThan(customerBody.indexOf('_customerLandingLogged = true')),
        );

        final providerBody = _methodBody(
          analytics,
          'logProviderLandingViewOnce',
        );
        expect(providerBody, contains('_canCollect()'));
        expect(
          providerBody.indexOf('_canCollect()'),
          lessThan(providerBody.indexOf('_providerLandingLogged = true')),
        );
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
