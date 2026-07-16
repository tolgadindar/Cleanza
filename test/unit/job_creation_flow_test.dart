import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/locality/locality_service.dart';
import 'package:cleanza/core/marketplace/address_visibility_policy.dart';
import 'package:cleanza/core/marketplace/emergency_request_builder.dart';
import 'package:cleanza/core/marketplace/job_lifecycle.dart';
import 'package:cleanza/core/marketplace/job_private_data.dart';
import 'package:cleanza/core/marketplace/safe_job_mapper.dart';
import 'package:cleanza/core/trust/trust_validation.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';

Map<String, dynamic> _normalCreatePayload({
  required String fullAddress,
  String? neighborhood,
  List<Map<String, dynamic>> media = const [],
}) {
  return {
    'id': 'job-normal-1',
    'customerId': 'customer-1',
    'category': 'Elektrik',
    'serviceType': 'Elektrik',
    'description': 'Açıklama en az otuz karakter olmalıdır test.',
    'city': 'İzmir',
    'district': 'Konak',
    'neighborhood': neighborhood ?? 'Murat',
    'fullAddress': fullAddress,
    'privateLocation': fullAddress,
    'addressLine': fullAddress,
    'publicLocationText': 'Murat, Konak, İzmir',
    'approximateLocationText': 'Murat, Konak, İzmir',
    'location': 'Murat, Konak, İzmir',
    'status': JobLifecycleStatus.waitingOffers,
    'paymentStatus': 'not_paid',
    'media': media,
    'mediaCount': media.length,
    'hasMedia': media.isNotEmpty,
    'createdAt': DateTime.now(),
    'updatedAt': DateTime.now(),
  };
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() async {
    LocalityService.resetForTest();
    await LocalityService.ensureLoaded();
  });

  group('Job creation payloads', () {
    test('1 normal job public payload keeps safe fields and hides full address', () {
      const fullAddress = '2510 SK no 4 Konak İzmir';
      final public = JobPrivateData.buildPublicWritePayload(
        _normalCreatePayload(fullAddress: fullAddress, media: const [
          {'url': 'https://example.com/a.jpg', 'type': 'image'},
        ]),
        customerId: 'customer-1',
      );

      expect(public['city'], 'İzmir');
      expect(public['district'], 'Konak');
      expect(public['neighborhood'], 'Murat');
      expect(public['publicLocationText'], 'Murat, Konak, İzmir');
      expect(public.containsKey('fullAddress'), isFalse);
      expect(public.containsKey('customerPhone'), isFalse);
      expect(public['hasPrivateCustomerData'], isTrue);
      expect(public['mediaCount'], 1);
    });

    test('2 emergency job public payload hides sensitive fields', () {
      final location = EmergencyRequestBuilder.resolveLocation(
        user: UserModel(
          uid: 'customer-1',
          email: 'a@test.com',
          userType: 'customer',
          createdAt: DateTime(2024),
        ),
        city: 'İzmir',
        district: 'Konak',
        neighborhood: 'Murat',
        fullAddress: '2510 SK no 4',
      );
      final payload = EmergencyRequestBuilder.buildFirestorePayload(
        jobId: 'job-emergency-1',
        customerId: 'customer-1',
        customerName: 'Müşteri',
        category: 'Elektrik',
        description: 'Acil elektrik arızası var.',
        location: location,
        media: const [
          {'url': 'https://example.com/a.jpg', 'type': 'image'},
        ],
      );
      final public = JobPrivateData.buildPublicWritePayload(
        payload,
        customerId: 'customer-1',
      );

      expect(public['isEmergency'], isTrue);
      expect(public['status'], JobLifecycleStatus.waitingOffers);
      expect(public['neighborhood'], 'Murat');
      expect(public.containsKey('fullAddress'), isFalse);
      expect(public.containsKey('coordinates'), isFalse);
      expect(public['publicLocationText'], contains('Murat'));
    });

    test('3 job creation validation fails when neighborhood missing', () {
      expect(
        TrustValidation.validateDetailedJobCreatePayload(
          customerId: 'customer-1',
          category: 'Elektrik',
          serviceType: 'Elektrik',
          city: 'İzmir',
          district: 'Konak',
          fullAddress: '2510 SK no 4 Konak İzmir',
          description: 'Açıklama en az otuz karakter olmalıdır test.',
          mediaCount: 1,
        ),
        'Lütfen mahalle seçin.',
      );
    });
  });

  group('Provider privacy after job creation', () {
    JobCard _legacyPublicJob() {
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
        customerPhone: '+905551112233',
        createdAt: DateTime.now(),
        firestoreStatus: JobLifecycleStatus.waitingOffers,
        paymentStatus: PaymentStatus.odemeAlinmadi,
      );
    }

    test('4 provider before payment cannot see full address from new public payload', () {
      const fullAddress = '2510 SK no 4';
      final public = JobPrivateData.buildPublicWritePayload(
        _normalCreatePayload(fullAddress: fullAddress),
        customerId: 'customer-1',
      );
      final job = SafeJobMapper.fromRawMapForViewer(
        public,
        viewerUid: 'provider-1',
      );
      expect(job.fullAddress, isNull);
      expect(
        AddressVisibilityPolicy.providerLocationChipLabel(job),
        'Murat, Konak, İzmir',
      );
    });

    test('5 provider before payment cannot see full address from legacy job', () {
      final safe = SafeJobMapper.forViewer(_legacyPublicJob(), viewerUid: 'provider-1');
      expect(safe.fullAddress, isNull);
      expect(safe.location, isNot(contains('2510')));
    });

    test('6 provider before payment cannot see phone', () {
      expect(
        AddressVisibilityPolicy.providerPhoneLabel(
          _legacyPublicJob(),
          viewerUid: 'provider-1',
        ),
        'Telefon, ödeme tamamlandıktan sonra açılır.',
      );
    });

    test('7 customer sees own full address', () {
      expect(
        AddressVisibilityPolicy.fullAddressForCustomer(
          _legacyPublicJob(),
          'customer-1',
        ),
        contains('2510'),
      );
    });

    test('8 accepted provider after payment sees full address', () {
      final job = _legacyPublicJob().copyWith(
        acceptedProviderId: 'provider-1',
        paymentStatus: PaymentStatus.odemeAlindi,
        firestoreStatus: JobLifecycleStatus.offerAccepted,
      );
      expect(
        AddressVisibilityPolicy.locationLabel(job, viewerUid: 'provider-1'),
        contains('2510'),
      );
    });

    test('9 non-accepted provider cannot see full address', () {
      final job = _legacyPublicJob().copyWith(
        acceptedProviderId: 'provider-1',
        paymentStatus: PaymentStatus.odemeAlindi,
        firestoreStatus: JobLifecycleStatus.offerAccepted,
      );
      final safe = SafeJobMapper.forViewer(job, viewerUid: 'provider-2');
      expect(safe.fullAddress, isNull);
    });

    test('10 public payload has publicLocationText and provider UI uses chip only', () {
      const fullAddress = '2510 SK no 4';
      final public = JobPrivateData.buildPublicWritePayload(
        _normalCreatePayload(fullAddress: fullAddress),
        customerId: 'customer-1',
      );
      expect(public['publicLocationText'], 'Murat, Konak, İzmir');
      final job = JobCard.fromMap(public, allowLocationAsFullAddress: false);
      expect(
        AddressVisibilityPolicy.providerLockedAddressCardText(job),
        'Adres, ödeme tamamlandıktan sonra açılır.',
      );
      expect(
        AddressVisibilityPolicy.providerLocationChipLabel(job),
        'Murat, Konak, İzmir',
      );
    });
  });
}
