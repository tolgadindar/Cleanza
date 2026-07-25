import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('Phase 12 canonical and private payment records are server-only', () {
    final rules = File('firestore.rules')
        .readAsStringSync()
        .replaceAll('\r\n', '\n');
    expect(
      rules,
      contains('match /payments/{paymentId} {\n      // Owners use the sanitized'),
    );
    expect(rules, contains('allow read: if isActiveAdmin();'));
    expect(rules, contains('match /paymentPrivate/{paymentId}'));
    expect(rules, contains('match /providerFinancePrivate/{providerId}'));
    expect(
      rules,
      contains(
        'match /providerFinancePrivate/{providerId} {\n      allow read, write: if false;',
      ),
    );
    expect(rules, contains('allow create, update, delete: if false;'));
    expect(
      rules,
      contains(
        'match /expenseVouchersPrivate/{voucherId} {\n      allow read, write: if false;',
      ),
    );
  });
}
