import 'package:cleanza/services/provider_finance_service.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('finance profile exposes the IBAN bank and the holder-name check', () {
    final profile = ProviderFinanceProfile.fromMap({
      'legalStatus': 'PERSONAL_NON_TAXPAYER',
      'reviewStatus': 'pending_accounting_review',
      'paymentEligible': false,
      'requiredFields': <String>[],
      'ibanMasked': '****1326',
      'ibanBank': 'Garanti BBVA',
      'ibanValid': true,
      'holderNameMatch': 'mismatch',
    });
    expect(profile.ibanBank, 'Garanti BBVA');
    expect(profile.ibanValid, isTrue);
    expect(profile.holderNameMatch, 'mismatch');
  });

  test('an older server response without the new fields still parses', () {
    final profile = ProviderFinanceProfile.fromMap({
      'reviewStatus': 'draft',
      'requiredFields': <String>[],
    });
    expect(profile.holderNameMatch, 'unknown');
    expect(profile.ibanBank, isNull);
    expect(profile.ibanValid, isNull);
  });
}
