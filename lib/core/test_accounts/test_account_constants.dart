/// Controlled Cleanza simple test accounts (see scripts/seed_test_accounts.js).
class TestAccountConstants {
  TestAccountConstants._();

  static const password = 'CleanzaTest123!';
  static const createdFor = 'cleanza_simple_test';

  static const customerEmail = 'customer.test@cleanza.com.tr';
  static const providerEmail = 'provider.test@cleanza.com.tr';
  static const discoveryEmail = 'discovery.test@cleanza.com.tr';

  /// Firestore-only phones (Auth users do not use these to avoid legacy conflicts).
  static const customerPhone = '+905550000101';
  static const providerPhone = '+905550000102';
  static const discoveryPhone = '+905550000103';

  static bool isMatrixEmail(String? email) {
    if (email == null || email.trim().isEmpty) return false;
    return allEmails.contains(email.trim().toLowerCase());
  }

  static const allEmails = [
    customerEmail,
    providerEmail,
    discoveryEmail,
  ];
}
