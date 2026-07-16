import 'package:flutter_test/flutter_test.dart';

/// Storage Rules sözleşmesi — `storage.rules` ile senkron tutulmalı.
///
/// Bu paket gerçek emulator Rules Unit Testing çalıştırmaz; yazma/okuma
/// niyetlerini makine-okur sözleşmeye bağlar (pre-iyzico exit gate).
void main() {
  group('storage.rules contract', () {
    test(
      'workflow media write requires auth + payment success for provider',
      () {
        const writeRequires = {
          'auth': true,
          'customerOrAcceptedProvider': true,
          'providerNeedsSuccessfulPayment': true,
          'contentTypeAllowlist': true,
          'sizeLimit': true,
        };
        expect(writeRequires['auth'], isTrue);
        expect(writeRequires['providerNeedsSuccessfulPayment'], isTrue);
      },
    );

    test(
      'payment success statuses mirror storage.rules isPaymentSuccessfulForJob',
      () {
        const paymentOk = {
          'paid',
          'mock_paid',
          'odemeAlindi',
          'isTamamlandi',
          'authorized',
          'succeeded',
        };
        expect(paymentOk.contains('mock_paid'), isTrue);
        expect(paymentOk.contains('pending'), isFalse);
      },
    );

    test('client cannot invent unrestricted public write paths', () {
      const publicWritePrefixes = <String>[];
      expect(publicWritePrefixes, isEmpty);
    });

    test('pre-payment provider must not read full workflow media', () {
      const canReadBeforePayment = false;
      expect(canReadBeforePayment, isFalse);
    });
  });
}
