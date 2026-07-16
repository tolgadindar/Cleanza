/// Controlled Cleanza simple test accounts (see scripts/seed_test_accounts.js).
///
/// Release/production builds must not expose test passwords.
library;

import 'package:flutter/foundation.dart';

class TestAccountConstants {
  TestAccountConstants._();

  /// Available only outside release builds. Prefer server-side seed/CRM tools.
  static String get password {
    if (kReleaseMode) {
      throw UnsupportedError(
        'Test account passwords are unavailable in release builds.',
      );
    }
    return _debugPassword;
  }

  static const _debugPassword = 'CleanzaTest123!';
  static const createdFor = 'cleanza_simple_test';

  static const customerEmail = 'customer.test@cleanza.com.tr';
  static const providerEmail = 'provider.test@cleanza.com.tr';
  static const discoveryEmail = 'discovery.test@cleanza.com.tr';
  static const superTestEmail = 'cleanza.supertest@cleanza.com.tr';

  /// Firestore-only phones (Auth users do not use these to avoid legacy conflicts).
  static const customerPhone = '+905550000101';
  static const providerPhone = '+905550000102';
  static const discoveryPhone = '+905550000103';

  static bool isMatrixEmail(String? email) {
    if (email == null || email.trim().isEmpty) return false;
    return allEmails.contains(email.trim().toLowerCase());
  }

  static bool isSuperTestEmail(String? email) {
    if (email == null || email.trim().isEmpty) return false;
    return email.trim().toLowerCase() == superTestEmail;
  }

  static const allEmails = [
    customerEmail,
    providerEmail,
    discoveryEmail,
    superTestEmail,
  ];
}
