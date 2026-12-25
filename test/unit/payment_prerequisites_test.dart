import 'package:cleanza/screens/customer_payment_identity_screen.dart';
import 'package:cleanza/services/provider_finance_service.dart';
import 'package:cleanza/widgets/provider/payout_readiness_gate.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('CustomerPaymentIdentityScreen.missingFields', () {
    test('empty account asks for everything', () {
      expect(
        CustomerPaymentIdentityScreen.missingFields({}),
        {'name', 'identityNumber', 'city', 'address'},
      );
    });

    test('a single-word name still counts as missing', () {
      final missing = CustomerPaymentIdentityScreen.missingFields({
        'fullName': 'Ismail',
        'identityNumber': '12345678901',
        'city': 'İzmir',
        'verifiedAddress': 'Alsancak Mah. 1. Sokak No 5',
      });
      expect(missing, {'name'});
    });

    test('the private-storage flag counts as having the identity number', () {
      final missing = CustomerPaymentIdentityScreen.missingFields({
        'fullName': 'Ismail Kaya',
        'hasPaymentIdentity': true,
        'city': 'İzmir',
        'verifiedAddress': 'Alsancak Mah. 1. Sokak No 5',
      });
      expect(missing, isEmpty);
    });

    test('a product order never asks for the identity number', () {
      expect(
        CustomerPaymentIdentityScreen.missingFields(
          {},
          forProductOrder: true,
        ),
        {'name', 'city', 'address'},
      );
      expect(
        CustomerPaymentIdentityScreen.missingFields({
          'fullName': 'Ismail Kaya',
          'city': 'İzmir',
          'verifiedAddress': 'Alsancak Mah. 1. Sokak No 5',
        }, forProductOrder: true),
        isEmpty,
      );
    });

    test('a service payment without the identity number still asks for it', () {
      expect(
        CustomerPaymentIdentityScreen.missingFields({
          'fullName': 'Ismail Kaya',
          'city': 'İzmir',
          'verifiedAddress': 'Alsancak Mah. 1. Sokak No 5',
        }),
        {'identityNumber'},
      );
    });

    test('complete account asks for nothing', () {
      expect(
        CustomerPaymentIdentityScreen.missingFields({
          'fullName': 'Ismail Kaya',
          'identityNumber': '12345678901',
          'city': 'İzmir',
          'verifiedAddress': 'Alsancak Mah. 1. Sokak No 5',
        }),
        isEmpty,
      );
    });
  });

  group('PayoutReadinessGate.isReady', () {
    ProviderFinanceProfile profile(String status, {bool eligible = false}) =>
        ProviderFinanceProfile.fromMap({
          'reviewStatus': status,
          'paymentEligible': eligible,
        });

    test('not started / draft blocks the offer prompt path', () {
      expect(PayoutReadinessGate.isReady(profile('draft')), isFalse);
      expect(PayoutReadinessGate.isReady(profile('rejected')), isFalse);
    });

    test('submitted for review or approved is ready', () {
      expect(
        PayoutReadinessGate.isReady(profile('pending_accounting_review')),
        isTrue,
      );
      expect(
        PayoutReadinessGate.isReady(
          profile('approved_for_invoice', eligible: true),
        ),
        isTrue,
      );
    });
  });
}
