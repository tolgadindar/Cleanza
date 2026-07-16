import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/job_address_privacy.dart';
import 'package:cleanza/core/marketplace/job_lifecycle.dart';
import 'package:cleanza/models/job_card.dart';

JobCard _job({
  String status = JobLifecycleStatus.waitingOffers,
  bool addressLocked = true,
  String? acceptedProviderId,
  String? privateLocation,
  String? publicLocationText,
  PaymentStatus paymentStatus = PaymentStatus.odemeAlinmadi,
}) {
  return JobCard(
    id: 'job-1',
    customerId: 'customer-1',
    title: 'Acil',
    description: 'Acil durum açıklaması',
    category: 'Elektrik',
    location: 'Konak, İzmir',
    city: 'İzmir',
    district: 'Konak',
    publicLocationText: publicLocationText ?? 'Konak, İzmir',
    privateLocation: privateLocation ?? 'Atatürk Cad. No:12 Konak İzmir',
    addressLocked: addressLocked,
    acceptedProviderId: acceptedProviderId,
    createdAt: DateTime(2024),
    firestoreStatus: status,
    paymentStatus: paymentStatus,
  );
}

void main() {
  group('JobAddressPrivacy', () {
    test('addressLocked true before offer acceptance', () {
      final job = _job();
      expect(job.addressLocked, isTrue);
      expect(
        JobAddressPrivacy.canViewFullAddress(job, viewerUid: 'provider-1'),
        isFalse,
      );
    });

    test('accepted provider without payment cannot see full address', () {
      final job = _job(
        status: JobLifecycleStatus.offerAccepted,
        addressLocked: false,
        acceptedProviderId: 'provider-1',
        paymentStatus: PaymentStatus.odemeAlinmadi,
      );
      expect(
        JobAddressPrivacy.canViewFullAddress(job, viewerUid: 'provider-1'),
        isFalse,
      );
      expect(
        JobAddressPrivacy.providerLocationLabel(job, viewerUid: 'provider-1'),
        isNot(contains('Atatürk')),
      );
    });

    test('accepted provider can see full address after payment success', () {
      final job = _job(
        status: JobLifecycleStatus.offerAccepted,
        addressLocked: false,
        acceptedProviderId: 'provider-1',
        paymentStatus: PaymentStatus.odemeAlindi,
      );
      expect(
        JobAddressPrivacy.canViewFullAddress(job, viewerUid: 'provider-1'),
        isTrue,
      );
      expect(
        JobAddressPrivacy.providerLocationLabel(job, viewerUid: 'provider-1'),
        contains('Atatürk'),
      );
    });

    test('accepted provider before offer acceptance still locked', () {
      final job = _job(
        status: JobLifecycleStatus.waitingOffers,
        addressLocked: true,
        acceptedProviderId: 'provider-1',
        paymentStatus: PaymentStatus.odemeAlinmadi,
      );
      expect(
        JobAddressPrivacy.canViewFullAddress(job, viewerUid: 'provider-1'),
        isFalse,
      );
    });

    test('non-accepted provider cannot see full address', () {
      final job = _job(
        status: JobLifecycleStatus.offerAccepted,
        addressLocked: false,
        acceptedProviderId: 'provider-1',
        paymentStatus: PaymentStatus.odemeAlindi,
      );
      expect(
        JobAddressPrivacy.canViewFullAddress(job, viewerUid: 'provider-2'),
        isFalse,
      );
      expect(
        JobAddressPrivacy.providerLocationLabel(job, viewerUid: 'provider-2'),
        'Konak, İzmir',
      );
    });
  });
}
