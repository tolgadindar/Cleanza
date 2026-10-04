import 'dart:async';

import 'package:firebase_analytics/firebase_analytics.dart';
import 'package:flutter/foundation.dart';

import '../core/analytics/attribution_capture_service.dart';
import '../core/legal/release/cookie_preferences_service.dart';
import 'meta_conversion_bridge.dart';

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
    final enabled = preferences.hasDecided && preferences.analyticsEnabled;
    await _analytics.setAnalyticsCollectionEnabled(enabled);
    if (enabled && kIsWeb) {
      ensureMetaPixelInitialized();
    }
    return enabled;
  }

  /// Log event
  Future<void> logEvent(String name, Map<String, Object>? parameters) async {
    try {
      if (!await _canCollect()) return;
      await _analytics.logEvent(name: name, parameters: parameters);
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
      trackMetaCompleteRegistration(method: method, role: role);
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
      await _analytics.logEvent(
        name: 'job_created',
        parameters: {
          'job_category': category,
          'requires_discovery': requiresDiscovery ? 'yes' : 'no',
        },
      );
      trackMetaJobCreated(
        category: category,
        requiresDiscovery: requiresDiscovery,
      );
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
    _customerLandingLogged = true;
    await logEvent('customer_landing_view', null);
  }

  Future<void> logProviderLandingViewOnce() async {
    if (_providerLandingLogged) return;
    _providerLandingLogged = true;
    await logEvent('provider_landing_view', null);
  }

  Future<void> logGuestJobStarted({required String category}) =>
      logEvent('guest_job_started', {'category': category});

  Future<void> logJobSummaryViewed({required String category}) =>
      logEvent('job_summary_viewed', {'category': category});

  Future<void> logAuthGateViewed({required String context}) =>
      logEvent('auth_gate_viewed', {'context': context});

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
      await _analytics.logEvent(
        name: 'provider_lead_submitted',
        parameters: await _withAttribution(const {}),
      );
      trackMetaProviderLead();
    } catch (e) {
      debugPrint('Provider lead analytics error: $e');
    }
  }

  /// Usta ad funnel: "WhatsApp'tan Yaz" was tapped (Meta `Contact`).
  Future<void> logProviderWhatsAppTapped() async {
    if (!await _canCollect()) return;
    try {
      await _analytics.logEvent(
        name: 'provider_whatsapp_tapped',
        parameters: await _withAttribution(const {}),
      );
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
