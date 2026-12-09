import 'dart:async';

import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_analytics/firebase_analytics.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';

import '../core/analytics/attribution_capture_service.dart';
import '../core/legal/release/cookie_preferences_service.dart';
import '../core/super_test/super_test_constants.dart';
import '../core/test_accounts/test_account_constants.dart';
import 'ga4_bridge.dart';
import 'google_ads_conversion_bridge.dart';
import 'meta_conversion_bridge.dart';

/// Google Ads "Kişi" conversion action (account's default lead goal,
/// AW-18548590476) — the only conversion action configured in the account.
/// Fired at the same points Meta's 'Lead' event fires, see
/// phase18_analytics_privacy_contract_test.dart.
const _googleAdsLeadConversionLabel = 'AW-18548590476/RqWuCOe_2a8dEIyP1IxF';

/// Firebase Analytics Service
/// Kullanıcı davranışlarını ve özellik kullanımını takip eder
class AnalyticsService {
  static final FirebaseAnalytics _analytics = FirebaseAnalytics.instance;

  // Singleton instance
  static final AnalyticsService instance = AnalyticsService._();
  AnalyticsService._() {
    // Tercih her kaydedildiğinde (banner veya Çerez Ayarları) izni hemen
    // uygula; yoksa Pixel ancak bir sonraki analitik olayda başlardı.
    CookiePreferencesService.revision.addListener(
      () => unawaited(syncConsent()),
    );
  }

  /// Kayıtlı izni uygular: izin varsa Firebase Analytics'i açar ve (Web'de)
  /// Meta Pixel'i başlatır, yoksa Firebase toplamayı kapatır. Uygulama
  /// açılışında ve her tercih değişikliğinde çağrılır.
  Future<void> syncConsent() async {
    try {
      await _canCollect();
    } catch (e) {
      debugPrint('Consent sync error: $e');
    }
  }

  Future<bool> _canCollect() async {
    final preferences = await CookiePreferencesService.load();
    final enabled =
        preferences.hasDecided &&
        preferences.analyticsEnabled &&
        !_isSandboxAccount();
    await _analytics.setAnalyticsCollectionEnabled(enabled);
    if (enabled && kIsWeb) {
      ensureMetaPixelInitialized();
      ensureGoogleAdsTagInitialized();
      ensureGa4Initialized();
      // UTM/click ids are only persisted on the device after consent.
      unawaited(AttributionCaptureService.captureFromCurrentUrl());
    } else if (kIsWeb) {
      // Consent absent or withdrawn: drop anything stored earlier.
      unawaited(AttributionCaptureService.clearStored());
    }
    return enabled;
  }

  /// Sandbox/QA accounts (Super Test, the fixed test-account matrix, and the
  /// release.*/*.test@ roster in .claude/testing/TEST_ACTORS.md) must never
  /// count toward real GA4/Meta conversion numbers — internal testing was
  /// silently inflating ad-measured signups/job-created events. Email alone
  /// is enough here: this only SUPPRESSES telemetry, it never grants a
  /// privilege (that stays server-verified per TEST_DATA_POLICY.md).
  bool _isSandboxAccount() {
    final email = FirebaseAuth.instance.currentUser?.email
        ?.trim()
        .toLowerCase();
    if (email == null || email.isEmpty) return false;
    if (TestAccountConstants.isMatrixEmail(email)) return true;
    if (SuperTestConstants.isSuperTestEmail(email)) return true;
    if (!email.endsWith('@cleanza.com.tr')) return false;
    return email.startsWith('release.') ||
        email.endsWith('.test@cleanza.com.tr');
  }

  /// Log event
  Future<void> logEvent(String name, Map<String, Object>? parameters) async {
    try {
      if (!await _canCollect()) return;
      await _analytics.logEvent(name: name, parameters: parameters);
      if (kIsWeb) trackGa4Event(name, parameters ?? const {});
    } catch (e) {
      // Analytics hataları uygulamayı etkilememeli
      debugPrint('Analytics error: $e');
    }
  }

  /// User login event
  Future<void> logLogin(String method, {required String role}) async {
    await logEvent('login', {'method': method, 'role': role});
  }

  /// User signup event
  Future<void> logSignUp(String method, {required String role}) async {
    if (!await _canCollect()) return;
    try {
      await _analytics.logEvent(
        name: 'sign_up',
        parameters: {'method': method, 'role': role},
      );
      if (kIsWeb) {
        trackGa4Event('sign_up', {'method': method, 'role': role});
      }
      final eventId = trackMetaCompleteRegistration(method: method, role: role);
      unawaited(_sendMetaServerEvent('CompleteRegistration', eventId));
    } catch (e) {
      debugPrint('Signup analytics error: $e');
    }
  }

  /// Job created event
  Future<void> logJobCreated({
    required String category,
    required bool requiresDiscovery,
  }) async {
    if (!await _canCollect()) return;
    try {
      final jobCreatedParams = {
        'job_category': category,
        'requires_discovery': requiresDiscovery ? 'yes' : 'no',
      };
      await _analytics.logEvent(
        name: 'job_created',
        parameters: jobCreatedParams,
      );
      if (kIsWeb) trackGa4Event('job_created', jobCreatedParams);
      final eventId = trackMetaJobCreated(
        category: category,
        requiresDiscovery: requiresDiscovery,
      );
      unawaited(_sendMetaServerEvent('JobCreated', eventId));
      if (kIsWeb) trackGoogleAdsConversion(_googleAdsLeadConversionLabel);
    } catch (e) {
      debugPrint('Job-created analytics error: $e');
    }
  }

  /// Job offer submitted event
  Future<void> logJobOfferSubmitted({required double amount}) async {
    await logEvent('job_offer_submitted', {'amount_band': _amountBand(amount)});
  }

  // --- Guest→auth→job funnel (2026-09-28) — customer and provider are
  // tracked as separate funnels per the cleanza.com.tr/cleanza-app-35ca2
  // domain split (see AppHostContext). Landing-view events fire at most
  // once per app session (module-level guard) since the landing widgets
  // can rebuild many times; the rest are one call per real occurrence, no
  // guard needed. Distinct names from the pre-existing logLogin/logSignUp/
  // logJobCreated above — no collision, additive only.
  bool _customerLandingLogged = false;
  bool _providerLandingLogged = false;

  Future<void> logCustomerLandingViewOnce() async {
    if (_customerLandingLogged) return;
    // Landing widgets build before the cookie banner decision exists (the
    // banner appears on the very same frame) — gate on _canCollect() here,
    // not just inside logEvent(), so a build that lands before consent is
    // decided doesn't permanently consume the "once" guard. The next
    // rebuild (e.g. after the visitor taps Kabul et, which notifies
    // CookiePreferencesService.revision) gets a real retry instead of
    // silently losing the top-of-funnel event forever (2026-10-31).
    if (!await _canCollect()) return;
    _customerLandingLogged = true;
    await logEvent('customer_landing_view', null);
  }

  Future<void> logProviderLandingViewOnce() async {
    if (_providerLandingLogged) return;
    if (!await _canCollect()) return;
    _providerLandingLogged = true;
    await logEvent('provider_landing_view', null);
  }

  Future<void> logGuestJobStarted({required String category}) =>
      logEvent('guest_job_started', {'category': category});

  Future<void> logJobSummaryViewed({required String category}) =>
      logEvent('job_summary_viewed', {'category': category});

  /// Also fires a Meta Pixel custom event (web only) — the clearest
  /// "about to convert" signal in the customer funnel, so Ads Manager can
  /// build a "reached signup but didn't finish" retargeting Custom
  /// Audience. The GA4 event alone can't power that: Meta never sees GA4
  /// events, only its own Pixel/CAPI ones (2026-11-05 red-team finding).
  Future<void> logAuthGateViewed({required String context}) async {
    await logEvent('auth_gate_viewed', {'context': context});
    if (kIsWeb) trackMetaJobIntentShown();
  }

  Future<void> logAuthMethodSelected({required String method}) =>
      logEvent('auth_method_selected', {'method': method});

  Future<void> logCustomerSignupCompleted({required String method}) async {
    await logEvent(
      'customer_signup_completed',
      await _withAttribution({'method': method}),
    );
  }

  Future<void> logCustomerLoginCompleted({required String method}) =>
      logEvent('customer_login_completed', {'method': method});

  // No job/user identifier here on purpose — see
  // phase18_analytics_privacy_contract_test.dart: analytics payloads must
  // never carry a direct identifier. category + attribution is enough to
  // measure the funnel; the specific job is not analytics' business.
  Future<void> logJobPublished({required String category}) async {
    await logEvent(
      'job_published',
      await _withAttribution({'category': category}),
    );
  }

  /// Usta ad funnel: a "Başvur" form was submitted (Meta `Lead`). No name or
  /// phone is sent — analytics payloads never carry identifiers.
  Future<void> logProviderLeadSubmitted() async {
    if (!await _canCollect()) return;
    try {
      final leadParams = await _withAttribution(const {});
      await _analytics.logEvent(
        name: 'provider_lead_submitted',
        parameters: leadParams,
      );
      if (kIsWeb) trackGa4Event('provider_lead_submitted', leadParams);
      final eventId = trackMetaProviderLead();
      unawaited(_sendMetaServerEvent('Lead', eventId));
      if (kIsWeb) trackGoogleAdsConversion(_googleAdsLeadConversionLabel);
    } catch (e) {
      debugPrint('Provider lead analytics error: $e');
    }
  }

  /// Müşteri ad funnel: the SMS-free "Cleanza Halletsin" form was submitted.
  /// GA4 event + the Meta job-intent custom event only — deliberately NOT a
  /// Meta `Lead`: the usta campaign optimises for `Lead`, and customer
  /// requests firing it would train that campaign on the wrong audience.
  /// Category only; never the name, phone or note.
  Future<void> logCustomerQuickLeadSubmitted({required String category}) async {
    if (!await _canCollect()) return;
    try {
      final params = await _withAttribution({'category': category});
      await _analytics.logEvent(
        name: 'customer_quick_lead_submitted',
        parameters: params,
      );
      if (kIsWeb) {
        trackGa4Event('customer_quick_lead_submitted', params);
        trackMetaJobIntentShown();
      }
    } catch (e) {
      debugPrint('Customer quick lead analytics error: $e');
    }
  }

  /// Usta ad funnel: "WhatsApp'tan Yaz" was tapped (Meta `Contact`).
  Future<void> logProviderWhatsAppTapped() async {
    if (!await _canCollect()) return;
    try {
      final contactParams = await _withAttribution(const {});
      await _analytics.logEvent(
        name: 'provider_whatsapp_tapped',
        parameters: contactParams,
      );
      if (kIsWeb) trackGa4Event('provider_whatsapp_tapped', contactParams);
      trackMetaProviderContact();
    } catch (e) {
      debugPrint('Provider contact analytics error: $e');
    }
  }

  Future<void> logCorporateSignupStarted() =>
      logEvent('corporate_signup_started', null);

  Future<void> logCorporateSignupCompleted() async {
    await logEvent(
      'corporate_signup_completed',
      await _withAttribution(const {}),
    );
  }

  /// Merges the first-touch UTM/click-id attribution (if any was captured
  /// this session — see AttributionCaptureService) into a conversion
  /// event's params, so the click that brought the customer here can be
  /// joined to the actual conversion in Analytics/BigQuery. Web-only; a
  /// no-op on Android where none is captured.
  Future<Map<String, Object>> _withAttribution(
    Map<String, Object> params,
  ) async {
    final attribution = await AttributionCaptureService.read();
    if (attribution == null || attribution.isEmpty) return params;
    return {...params, ...attribution};
  }

  // Conversions API corroboration — fires right after the browser Pixel
  // event above, carrying the same event_id so Meta dedups the pair instead
  // of double-counting. Only called with a non-null eventId, which only
  // happens once the Pixel itself already fired (i.e. consent was already
  // granted — _canCollect() gated the caller before this point). Web-only:
  // there is no browser Pixel/fbp/fbc on Android to corroborate.
  Future<void> _sendMetaServerEvent(String eventName, String? eventId) async {
    if (eventId == null || !kIsWeb) return;
    try {
      // The callable refuses events without an explicit consent attestation
      // (server cannot read the browser's cookie choice). Re-check here so the
      // flag is only ever sent while consent is actually on.
      final preferences = await CookiePreferencesService.load();
      if (!(preferences.hasDecided && preferences.analyticsEnabled)) return;
      final cookies = readMetaFbCookies();
      await FirebaseFunctions.instance
          .httpsCallable('trackMetaServerEvent')
          .call({
            'eventName': eventName,
            'eventId': eventId,
            'consentGranted': true,
            'eventSourceUrl': Uri.base.toString(),
            if (cookies.fbp != null) 'fbp': cookies.fbp,
            if (cookies.fbc != null) 'fbc': cookies.fbc,
          });
    } catch (e) {
      debugPrint('Meta CAPI server event error: $e');
    }
  }

  String _amountBand(double amount) {
    if (amount < 1000) return 'under_1000';
    if (amount < 5000) return '1000_4999';
    if (amount < 20000) return '5000_19999';
    if (amount < 100000) return '20000_99999';
    return '100000_plus';
  }

  /// Payment funnel — lets us see where checkout attempts actually drop
  /// off (started vs. opened vs. held vs. failed vs. blocked on missing
  /// KYC) instead of guessing from support tickets.
  Future<void> logPaymentFunnelStep(
    String step, {
    required String purpose,
    String? reason,
  }) async {
    await logEvent('payment_funnel', {
      'step': step,
      'purpose': purpose,
      if (reason != null) 'reason': reason,
    });
  }

  /// Screen view event
  Future<void> logScreenView(String screenName) async {
    if (!await _canCollect()) return;
    await _analytics.logScreenView(screenName: screenName);
    if (kIsWeb) {
      trackGa4Event('screen_view', {'screen_name': screenName});
    }
  }

  /// User property set (e.g., user type)
  Future<void> setUserProperty(String name, String value) async {
    try {
      if (!await _canCollect()) return;
      await _analytics.setUserProperty(name: name, value: value);
    } catch (e) {
      debugPrint('Analytics user property error: $e');
    }
  }

  /// Clear any previously assigned analytics identity on logout.
  Future<void> clearUserId() async {
    try {
      if (!await _canCollect()) return;
      await _analytics.setUserId(id: null);
    } catch (e) {
      debugPrint('Analytics clearUserId error: $e');
    }
  }
}
