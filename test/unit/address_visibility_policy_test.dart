import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/address_visibility_policy.dart';
import 'package:cleanza/core/marketplace/emergency_request_builder.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/widgets/marketplace/structured_address_fields.dart';

JobCard _job({
  String status = 'waiting_offers',
  PaymentStatus payment = PaymentStatus.odemeAlinmadi,
  String? acceptedProviderId,
  bool addressLocked = true,
  String? publicLocationText,
  String? fullAddress,
  String? location,
  String? city = 'İzmir',
  String? district = 'Konak',
  String? neighborhood = 'Alsancak',
}) {
  return JobCard(
    id: 'job-1',
    customerId: 'customer-1',
    title: 'Elektrik',
    description: 'Açıklama yeterince uzun',
    category: 'Elektrik',
    location: location ?? 'Alsancak, Konak, İzmir',
    city: city,
    district: district,
    neighborhood: neighborhood,
    publicLocationText: publicLocationText ?? 'Alsancak, Konak, İzmir',
    fullAddress: fullAddress ?? 'Atatürk Cad. No:12 Konak İzmir',
    privateLocation: fullAddress ?? 'Atatürk Cad. No:12 Konak İzmir',
    addressLocked: addressLocked,
    acceptedProviderId: acceptedProviderId,
    createdAt: DateTime.now(),
    firestoreStatus: status,
    paymentStatus: payment,
    coordinates: const {'lat': 38.42, 'lng': 27.14},
  );
}

void main() {
  group('AddressVisibilityPolicy', () {
    test('1 provider before payment does not see 2510 SK no 4', () {
      final job = _job(
        location: '2510 SK no 4',
        publicLocationText: '2510 SK no 4',
        fullAddress: '2510 SK no 4',
        neighborhood: 'Murat',
        district: 'Konak',
        city: 'İzmir',
      );
      final label = AddressVisibilityPolicy.publicLocationForProvider(
        job,
        'provider-1',
      );
      expect(label, isNot(contains('2510')));
      expect(label.toLowerCase(), isNot(contains('sk')));
      expect(label.toLowerCase(), isNot(contains('no 4')));
    });

    test('2 provider before payment sees only city/district/neighborhood', () {
      final job = _job(
        acceptedProviderId: 'provider-1',
        location: '2510 SK no 4',
        publicLocationText: '2510 SK no 4',
        neighborhood: 'Murat',
        district: 'Konak',
        city: 'İzmir',
      );
      expect(
        AddressVisibilityPolicy.canViewFullAddress(
          job,
          viewerUid: 'provider-1',
        ),
        isFalse,
      );
      expect(
        AddressVisibilityPolicy.publicLocationForProvider(job, 'provider-1'),
        'Murat, Konak, İzmir',
      );
    });

    test(
      '3 provider before payment sees Adres, ödeme tamamlandıktan sonra açılır. when locality missing',
      () {
        final job = _job(
          location: '2510 SK no 4',
          publicLocationText: '2510 SK no 4',
          neighborhood: '2510 SK no 4',
          city: null,
          district: null,
        );
        expect(
          AddressVisibilityPolicy.providerLockedLocationLabel(job),
          AddressVisibilityPolicy.providerLockedAddressText,
        );
      },
    );

    test('4 accepted provider after successful payment sees full address', () {
      final job = _job(
        status: 'payment_received',
        payment: PaymentStatus.odemeAlindi,
        acceptedProviderId: 'provider-1',
        addressLocked: false,
      );
      expect(
        AddressVisibilityPolicy.canViewFullAddress(
          job,
          viewerUid: 'provider-1',
        ),
        isTrue,
      );
      expect(
        AddressVisibilityPolicy.publicLocationForProvider(job, 'provider-1'),
        contains('Atatürk'),
      );
    });

    test('assigned discovery operator after payment sees full address', () {
      final job = _job(
        status: 'payment_received',
        payment: PaymentStatus.mockPaid,
      ).copyWith(assignedDiscoveryOperatorId: 'op-1');
      expect(
        AddressVisibilityPolicy.canViewFullAddress(job, viewerUid: 'op-1'),
        isTrue,
      );
      expect(
        AddressVisibilityPolicy.canViewFullAddress(job, viewerUid: 'other'),
        isFalse,
      );
    });

    test('membership alone does not unlock; assignment grant does', () {
      final paid = _job(status: 'in_progress', payment: PaymentStatus.mockPaid);
      expect(
        AddressVisibilityPolicy.canViewFullAddress(paid, viewerUid: 'member-1'),
        isFalse,
      );
      final assigned = paid.copyWith(assignedTeamMemberId: 'member-1');
      expect(
        AddressVisibilityPolicy.canViewFullAddress(
          assigned,
          viewerUid: 'member-1',
        ),
        isTrue,
      );
      final granted = paid.copyWith(addressViewerUids: ['member-2']);
      expect(
        AddressVisibilityPolicy.canViewFullAddress(
          granted,
          viewerUid: 'member-2',
        ),
        isTrue,
      );
    });

    test('5 non-accepted provider never sees full address', () {
      final job = _job(
        status: 'offer_accepted',
        payment: PaymentStatus.odemeAlindi,
        acceptedProviderId: 'provider-1',
        addressLocked: false,
      );
      expect(
        AddressVisibilityPolicy.canViewFullAddress(
          job,
          viewerUid: 'provider-2',
        ),
        isFalse,
      );
      expect(
        AddressVisibilityPolicy.publicLocationForProvider(job, 'provider-2'),
        'Alsancak, Konak, İzmir',
      );
    });

    test('6 customer sees own full address', () {
      final job = _job();
      expect(
        AddressVisibilityPolicy.fullAddressForCustomer(job, 'customer-1'),
        contains('Atatürk'),
      );
      expect(
        AddressVisibilityPolicy.locationLabel(
          job,
          viewerUid: 'customer-1',
          isCustomerViewer: true,
        ),
        contains('Atatürk'),
      );
    });

    test(
      'provider before payment does not see street/no even if location field leaks',
      () {
        final job = _job(
          location: 'Atatürk Cad. No:12 Konak İzmir',
          publicLocationText: 'Atatürk Cad. No:12 Konak İzmir',
        );
        final label = AddressVisibilityPolicy.publicLocationForProvider(
          job,
          'provider-1',
        );
        expect(label, 'Alsancak, Konak, İzmir');
        expect(label.toLowerCase(), isNot(contains('cad')));
        expect(label.toLowerCase(), isNot(contains('no:12')));
      },
    );

    test('safeJobForProvider hides fullAddress before payment', () {
      final safe = AddressVisibilityPolicy.safeJobForProvider(
        _job(),
        'provider-1',
      );
      expect(safe['canViewFullAddress'], isFalse);
      expect(safe.containsKey('fullAddress'), isFalse);
    });

    test('providerId alone does not unlock full address', () {
      final job = JobCard(
        id: 'job-2',
        customerId: 'customer-1',
        title: 'Elektrik',
        description: 'Açıklama yeterince uzun',
        category: 'Elektrik',
        location: 'Murat, Konak, İzmir',
        city: 'İzmir',
        district: 'Konak',
        neighborhood: 'Murat',
        fullAddress: '2510 SK no 4',
        privateLocation: '2510 SK no 4',
        providerId: 'provider-1',
        createdAt: DateTime.now(),
        firestoreStatus: 'waiting_offers',
        paymentStatus: PaymentStatus.odemeAlindi,
      );
      expect(
        AddressVisibilityPolicy.canViewFullAddress(
          job,
          viewerUid: 'provider-1',
        ),
        isFalse,
      );
    });
  });

  group('JobStatusMapper cancellation', () {
    test('customer can cancel waiting offers', () {
      final job = _job();
      expect(
        JobStatusMapper.canCustomerCancel(job, actorUid: job.customerId),
        isTrue,
      );
    });

    test('customer cannot cancel after provider route started', () {
      final job = _job(
        status: 'offer_accepted',
        acceptedProviderId: 'provider-1',
      ).copyWith(providerLocation: const {'lat': 38.4, 'lng': 27.1});
      expect(JobStatusMapper.canCustomerCancel(job), isFalse);
    });
  });

  group('StructuredAddressSelection', () {
    test('requires city district neighborhood', () {
      const selection = StructuredAddressSelection(
        city: 'İzmir',
        district: 'Konak',
      );
      expect(selection.validate(requireFullAddress: true), isNotNull);
    });
  });

  group('EmergencyRequestBuilder', () {
    test('builds payload with required emergency fields', () {
      final location = EmergencyRequestBuilder.resolveLocation(
        user: UserModel(
          uid: 'customer-1',
          email: 'a@test.com',
          userType: 'customer',
          createdAt: DateTime(2024),
        ),
        city: 'İzmir',
        district: 'Konak',
        neighborhood: 'Alsancak',
        fullAddress: 'Atatürk Cad. No:12 Konak İzmir',
      );

      final payload = EmergencyRequestBuilder.buildFirestorePayload(
        jobId: 'job-emergency-1',
        customerId: 'customer-1',
        customerName: 'Müşteri',
        category: 'Elektrik',
        description: 'Acil elektrik arızası var.',
        location: location,
      );

      expect(payload['isEmergency'], isTrue);
      expect(payload['status'], 'waiting_offers');
      expect(payload['paymentStatus'], 'odemeAlinmadi');
      expect(payload['neighborhood'], 'Alsancak');
      expect(payload['location'], isNot(contains('Atatürk')));
    });
  });
}
