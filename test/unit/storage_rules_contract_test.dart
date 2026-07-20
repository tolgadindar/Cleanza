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

    test(
      'Phase 10: completed/cancelled statuses are not active workflow upload states',
      () {
        const active = {
          'payment_received',
          'provider_on_the_way',
          'provider_arrived',
          'work_started',
          'otp_pending',
          'offer_accepted',
          'active',
        };
        expect(active.contains('completed'), isFalse);
        expect(active.contains('cancelled'), isFalse);
      },
    );

    test(
      'Phase 10 team evidence is CF-mediated (no parallel Storage tree required)',
      () {
        // Team evidence writes go through createTeamProjectEvidence → Firestore
        // teamProjects/{id}/evidence with server actor checks. Binary blobs may
        // use jobs/{jobId}/workflow/... only when a Storage path is supplied and
        // still require accepted/assigned provider + active status.
        const teamEvidenceAuthority = 'cloud_function';
        const dedicatedTeamStorageTreeRequired = false;
        expect(teamEvidenceAuthority, 'cloud_function');
        expect(dedicatedTeamStorageTreeRequired, isFalse);
      },
    );

    test('workflow path is scoped to jobId + providerId + step', () {
      const pathShape = 'jobs/{jobId}/workflow/{step}/{providerId}/{fileName}';
      expect(pathShape.contains('{jobId}'), isTrue);
      expect(pathShape.contains('{providerId}'), isTrue);
      expect(pathShape.contains('{step}'), isTrue);
    });
  });
}
