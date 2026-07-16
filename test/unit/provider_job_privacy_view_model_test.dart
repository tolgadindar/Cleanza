import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/address_visibility_policy.dart';
import 'package:cleanza/core/marketplace/job_lifecycle.dart';
import 'package:cleanza/core/marketplace/provider_job_privacy_view_model.dart';
import 'package:cleanza/core/marketplace/safe_job_mapper.dart';
import 'package:cleanza/models/job_card.dart';

JobCard _legacyJob({
  String status = JobLifecycleStatus.waitingOffers,
  PaymentStatus paymentStatus = PaymentStatus.odemeAlinmadi,
  String? acceptedProviderId,
}) {
  return JobCard(
    id: 'job-legacy',
    customerId: 'customer-1',
    title: 'Elektrik',
    description: 'Açıklama yeterince uzun',
    category: 'Elektrik',
    location: '2510 SK no 4',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Murat',
    fullAddress: '2510 SK no 4',
    privateLocation: '2510 SK no 4',
    customerPhone: '+905551112233',
    coordinates: const {'lat': 38.42, 'lng': 27.14},
    floor: '3',
    createdAt: DateTime.now(),
    firestoreStatus: status,
    paymentStatus: paymentStatus,
    acceptedProviderId: acceptedProviderId,
  );
}

void main() {
  group('ProviderJobPrivacyViewModel', () {
    test('1 provider before accepted offer does not see 2510 SK no 4', () {
      final privacy = ProviderJobPrivacyViewModel.forJob(
        _legacyJob(),
        currentProviderId: 'provider-1',
      );

      expect(privacy.safeLocationText, isNot(contains('2510')));
      expect(privacy.locationChipLabel(), isNot(contains('2510')));
      expect(privacy.customerCard(), isNull);
    });

    test('2 provider before payment sees locked address text', () {
      final privacy = ProviderJobPrivacyViewModel.forJob(
        _legacyJob(),
        currentProviderId: 'provider-1',
      );

      expect(
        privacy.lockedAddressText,
        'Adres, ödeme tamamlandıktan sonra açılır.',
      );
    });

    test('3 provider before accepted offer sees only neighborhood/district/city', () {
      final privacy = ProviderJobPrivacyViewModel.forJob(
        _legacyJob(),
        currentProviderId: 'provider-1',
      );

      expect(privacy.safeLocationText, 'Murat, Konak, İzmir');
    });

    test('4 provider before payment does not see phone', () {
      final privacy = ProviderJobPrivacyViewModel.forJob(
        _legacyJob(),
        currentProviderId: 'provider-1',
      );

      expect(
        privacy.lockedPhoneText,
        'Telefon, ödeme tamamlandıktan sonra açılır.',
      );
      expect(privacy.customerCard()?.phone, isNull);
    });

    test('5 provider who sent offer but was not accepted does not see customer card', () {
      final privacy = ProviderJobPrivacyViewModel.forJob(
        _legacyJob(
          status: JobLifecycleStatus.offerAccepted,
          acceptedProviderId: 'provider-accepted',
        ),
        currentProviderId: 'provider-offer-only',
      );

      expect(privacy.canProviderSeeCustomerCard, isFalse);
      expect(privacy.customerCard(), isNull);
      expect(privacy.safeLocationText, isNot(contains('2510')));
    });

    test('6 accepted provider sees customer card only after payment', () {
      final locked = ProviderJobPrivacyViewModel.forJob(
        _legacyJob(
          status: JobLifecycleStatus.offerAccepted,
          acceptedProviderId: 'provider-1',
        ),
        currentProviderId: 'provider-1',
      );
      expect(locked.canProviderSeeCustomerCard, isFalse);

      final privacy = ProviderJobPrivacyViewModel.forJob(
        _legacyJob(
          status: JobLifecycleStatus.offerAccepted,
          acceptedProviderId: 'provider-1',
          paymentStatus: PaymentStatus.odemeAlindi,
        ),
        currentProviderId: 'provider-1',
      );

      expect(privacy.canProviderSeeCustomerCard, isTrue);
      final card = privacy.customerCard(customerName: 'Ayşe Yılmaz');
      expect(card, isNotNull);
      expect(card!.fullName, 'Ayşe Yılmaz');
    });

    test('7 accepted provider sees full address and phone after payment', () {
      final privacy = ProviderJobPrivacyViewModel.forJob(
        _legacyJob(
          status: JobLifecycleStatus.offerAccepted,
          acceptedProviderId: 'provider-1',
          paymentStatus: PaymentStatus.odemeAlindi,
        ),
        currentProviderId: 'provider-1',
      );

      final card = privacy.customerCard();
      expect(card, isNotNull);
      expect(card!.fullAddress, contains('2510'));
      expect(card.phone, contains('555'));
    });

    test('8 other providers do not see accepted customer full address', () {
      final job = _legacyJob(
        status: JobLifecycleStatus.offerAccepted,
        acceptedProviderId: 'provider-1',
        paymentStatus: PaymentStatus.odemeAlindi,
      );
      final safe = SafeJobMapper.forViewer(job, viewerUid: 'provider-2');
      final privacy = ProviderJobPrivacyViewModel.forJob(
        safe,
        currentProviderId: 'provider-2',
      );

      expect(privacy.canProviderSeeCustomerCard, isFalse);
      expect(privacy.customerCard(), isNull);
      expect(privacy.safeLocationText, 'Murat, Konak, İzmir');
      expect(
        AddressVisibilityPolicy.canViewFullAddress(job, viewerUid: 'provider-2'),
        isFalse,
      );
    });

    test('legacy street stored in neighborhood is ignored before acceptance', () {
      final job = _legacyJob().copyWith(
        neighborhood: '2510 SK no 4',
        city: 'İzmir',
        district: 'Konak',
      );
      final privacy = ProviderJobPrivacyViewModel.forJob(
        job,
        currentProviderId: 'provider-1',
      );

      expect(privacy.safeLocationText, 'Konak, İzmir');
      expect(privacy.safeLocationText, isNot(contains('2510')));
    });
  });
}
