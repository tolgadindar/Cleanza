import 'package:firebase_analytics/firebase_analytics.dart';
import 'package:flutter/foundation.dart';

/// Firebase Analytics Service
/// Kullanıcı davranışlarını ve özellik kullanımını takip eder
class AnalyticsService {
  static final FirebaseAnalytics _analytics = FirebaseAnalytics.instance;
  
  // Singleton instance
  static final AnalyticsService instance = AnalyticsService._();
  AnalyticsService._();

  /// Log event
  Future<void> logEvent(String name, Map<String, Object>? parameters) async {
    try {
      await _analytics.logEvent(
        name: name,
        parameters: parameters,
      );
    } catch (e) {
      // Analytics hataları uygulamayı etkilememeli
      debugPrint('Analytics error: $e');
    }
  }

  /// User login event
  Future<void> logLogin(String method) async {
    await logEvent('login', {'method': method});
  }

  /// User signup event
  Future<void> logSignUp(String method) async {
    await logEvent('sign_up', {'method': method});
  }

  /// Job created event
  Future<void> logJobCreated(String category, String? budget) async {
    await logEvent('job_created', {
      'job_category': category,
      'job_budget': budget ?? 'unknown',
    });
  }

  /// Job offer submitted event
  Future<void> logJobOfferSubmitted(String jobId, double amount) async {
    await logEvent('job_offer_submitted', {
      'job_id': jobId,
      'offer_amount': amount,
    });
  }

  /// Screen view event
  Future<void> logScreenView(String screenName) async {
    await _analytics.logScreenView(screenName: screenName);
  }

  /// User property set (e.g., user type)
  Future<void> setUserProperty(String name, String value) async {
    try {
      await _analytics.setUserProperty(name: name, value: value);
    } catch (e) {
      debugPrint('Analytics user property error: $e');
    }
  }

  /// Set user ID
  Future<void> setUserId(String userId) async {
    try {
      await _analytics.setUserId(id: userId);
    } catch (e) {
      debugPrint('Analytics setUserId error: $e');
    }
  }
}

