import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/address_visibility_policy.dart';
import 'package:cleanza/core/marketplace/safe_job_mapper.dart';
import 'package:cleanza/models/job_card.dart';

JobCard _legacyJob() {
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
    firestoreStatus: 'waiting_offers',
    paymentStatus: PaymentStatus.odemeAlinmadi,
  );
}

void main() {
  group('SafeJobMapper', () {
    test('10 legacy public job doc is sanitized for provider UI', () {
      final safe = SafeJobMapper.forViewer(_legacyJob(), viewerUid: 'provider-1');
      expect(safe.fullAddress, isNull);
      expect(safe.customerPhone, isNull);
      expect(safe.coordinates, isNull);
      expect(safe.floor, isNull);
      expect(safe.location, 'Murat, Konak, İzmir');
      expect(safe.location.toLowerCase(), isNot(contains('2510')));
    });

    test('redactRawMap removes sensitive keys from legacy Firestore map', () {
      final raw = {
        'id': 'job-legacy',
        'customerId': 'customer-1',
        'title': 'Elektrik',
        'description': 'Açıklama',
        'category': 'Elektrik',
        'location': '2510 SK no 4',
        'fullAddress': '2510 SK no 4',
        'customerPhone': '+905551112233',
        'city': 'İzmir',
        'district': 'Konak',
        'neighborhood': 'Murat',
      };
      final redacted = SafeJobMapper.redactRawMap(raw);
      expect(redacted.containsKey('fullAddress'), isFalse);
      expect(redacted.containsKey('customerPhone'), isFalse);
      expect(redacted['location'], 'Murat, Konak, İzmir');
    });
  });

  group('AddressVisibilityPolicy provider privacy', () {
    test('1 provider before payment does not see 2510 SK no 4', () {
      final job = _legacyJob();
      final label = AddressVisibilityPolicy.providerLocationChipLabel(job);
      expect(label, isNot(contains('2510')));
    });

    test('2 provider before payment does not see phone', () {
      final job = _legacyJob();
      expect(
        AddressVisibilityPolicy.providerPhoneLabel(job, viewerUid: 'provider-1'),
        AddressVisibilityPolicy.providerLockedPhonePlaceholder,
      );
    });

    test('3 provider before payment sees only Murat Konak İzmir', () {
      final job = _legacyJob();
      expect(
        AddressVisibilityPolicy.providerLocationChipLabel(job),
        'Murat, Konak, İzmir',
      );
    });

    test('4 provider before payment sees Adres, ödeme tamamlandıktan sonra açılır. on locked card', () {
      final job = _legacyJob();
      expect(
        AddressVisibilityPolicy.providerLockedAddressCardText(job),
        'Adres, ödeme tamamlandıktan sonra açılır.',
      );
    });

    test('5 provider before payment sees Telefon, ödeme tamamlandıktan sonra açılır.', () {
      final job = _legacyJob();
      expect(
        AddressVisibilityPolicy.providerPhoneLabel(job, viewerUid: 'provider-1'),
        'Telefon, ödeme tamamlandıktan sonra açılır.',
      );
    });

    test('6 accepted provider after payment sees full address', () {
      final job = _legacyJob().copyWith(
        acceptedProviderId: 'provider-1',
        paymentStatus: PaymentStatus.odemeAlindi,
        firestoreStatus: 'offer_accepted',
      );
      expect(
        AddressVisibilityPolicy.canViewFullAddress(job, viewerUid: 'provider-1'),
        isTrue,
      );
      expect(
        AddressVisibilityPolicy.locationLabel(job, viewerUid: 'provider-1'),
        contains('2510'),
      );
    });

    test('7 accepted provider after payment sees phone', () {
      final job = _legacyJob().copyWith(
        acceptedProviderId: 'provider-1',
        paymentStatus: PaymentStatus.odemeAlindi,
        firestoreStatus: 'offer_accepted',
      );
      expect(
        AddressVisibilityPolicy.providerPhoneLabel(job, viewerUid: 'provider-1'),
        contains('555'),
      );
    });

    test('8 non-accepted provider never sees full address', () {
      final job = _legacyJob().copyWith(
        acceptedProviderId: 'provider-1',
        paymentStatus: PaymentStatus.odemeAlindi,
      );
      final safe = SafeJobMapper.forViewer(job, viewerUid: 'provider-2');
      expect(safe.fullAddress, isNull);
      expect(
        AddressVisibilityPolicy.providerLocationChipLabel(safe),
        'Murat, Konak, İzmir',
      );
    });

    test('9 customer sees own full address', () {
      final job = _legacyJob();
      expect(
        AddressVisibilityPolicy.fullAddressForCustomer(job, 'customer-1'),
        contains('2510'),
      );
    });
  });
}
