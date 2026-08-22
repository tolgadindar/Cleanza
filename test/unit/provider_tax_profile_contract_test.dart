import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test(
    'provider tax screen uses trusted callable and dynamic legal statuses',
    () {
      final screen = File(
        'lib/screens/tax_settings_screen.dart',
      ).readAsStringSync();
      final service = File(
        'lib/services/provider_finance_service.dart',
      ).readAsStringSync();
      expect(screen, contains('LIMITED_OR_JOINT_STOCK_COMPANY'));
      expect(screen, contains('PRIVATE_COMPANY'));
      expect(screen, contains('PERSONAL_NON_TAXPAYER'));
      expect(screen, contains('expenseVoucherDeclaration'));
      expect(screen, contains('expenseVoucherConsent'));
      expect(service, contains("httpsCallable('saveProviderFinanceProfile')"));
      expect(screen, isNot(contains('updateUser(')));
      expect(screen, isNot(contains('createSubMerchant')));
    },
  );

  test('client model never contains unmasked legal identifiers', () {
    final service = File(
      'lib/services/provider_finance_service.dart',
    ).readAsStringSync();
    expect(service, contains('ibanMasked'));
    expect(service, isNot(contains('taxNumber;')));
    expect(service, isNot(contains('identityNumber;')));
    expect(service, isNot(contains('final String? taxNumber;')));
    expect(service, isNot(contains('final String? identityNumber;')));
    expect(service, isNot(contains('final String? iban;')));
  });

  test('legacy user model no longer serializes private finance fields', () {
    final model = File('lib/models/user_model.dart').readAsStringSync();
    final toMap = model.substring(
      model.indexOf('Map<String, dynamic> toMap()'),
    );
    expect(toMap, isNot(contains("'iban': iban")));
    expect(toMap, isNot(contains("'taxNumber': taxNumber")));
    expect(toMap, isNot(contains("'taxOffice': taxOffice")));
    expect(toMap, isNot(contains("'identityNumber': identityNumber")));
  });

  test('withdrawal flow never reads or copies a client IBAN', () {
    final screen = File(
      'lib/screens/provider_earnings_screen.dart',
    ).readAsStringSync();
    final service = File(
      'lib/services/provider_finance_service.dart',
    ).readAsStringSync();
    expect(screen, isNot(contains('user.iban')));
    expect(screen, isNot(contains('widget.iban')));
    expect(
      service,
      contains("httpsCallable('createProviderWithdrawalRequest')"),
    );
  });
}
