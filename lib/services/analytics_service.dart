import 'package:firebase_analytics/firebase_analytics.dart';
import 'package:flutter/foundation.dart';

import '../core/legal/release/cookie_preferences_service.dart';

/// Firebase Analytics Service
/// Kullanıcı davranışlarını ve özellik kullanımını takip eder
class AnalyticsService {
  static final FirebaseAnalytics _analytics = FirebaseAnalytics.instance;

  // Singleton instance
  static final AnalyticsService instance = AnalyticsService._();
  AnalyticsService._();

  Future<bool> _canCollect() async {
    final preferences = await CookiePreferencesService.load();
    final enabled = preferences.hasDecided && preferences.analyticsEnabled;
    await _analytics.setAnalyticsCollectionEnabled(enabled);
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
    await logEvent('sign_up', {'method': method, 'role': role});
  }

  /// Job created event
  Future<void> logJobCreated({
    required String category,
    required bool requiresDiscovery,
  }) async {
    await logEvent('job_created', {
      'job_category': category,
      'requires_discovery': requiresDiscovery ? 'yes' : 'no',
    });
  }

  /// Job offer submitted event
  Future<void> logJobOfferSubmitted({required double amount}) async {
    await logEvent('job_offer_submitted', {'amount_band': _amountBand(amount)});
  }

  String _amountBand(double amount) {
    if (amount < 1000) return 'under_1000';
    if (amount < 5000) return '1000_4999';
    if (amount < 20000) return '5000_19999';
    if (amount < 100000) return '20000_99999';
    return '100000_plus';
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
