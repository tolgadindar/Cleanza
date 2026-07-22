import 'package:cleanza/models/payment_transaction.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('Phase 12 held and released states map to paid without using client amount', () {
    final held = PaymentTransaction.fromMap('p1', {
      'customerId': 'c1',
      'jobId': 'j1',
      'grossMinor': 12345,
      'state': 'paid_held',
    });
    final released = PaymentTransaction.fromMap('p2', {
      'customerId': 'c1',
      'jobId': 'j1',
      'grossMinor': 12345,
      'state': 'provider_release_approved',
    });
    expect(held.amount, 123.45);
    expect(held.isPaid, isTrue);
    expect(released.isPaid, isTrue);
  });

  test('fraud review stays pending', () {
    final payment = PaymentTransaction.fromMap('p', {
      'customerId': 'c',
      'jobId': 'j',
      'state': 'fraud_review',
    });
    expect(payment.isPending, isTrue);
  });
}
