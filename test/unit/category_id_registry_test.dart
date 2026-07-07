import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/marketplace/category_id_registry.dart';
import 'package:cleanza/core/marketplace/provider_job_match_helpers.dart';
import 'package:cleanza/core/marketplace/service_coverage_service.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';

void main() {
  group('CategoryIdRegistry', () {
    test('electric aliases to elektrik', () {
      expect(CategoryIdRegistry.canonicalKey('electric'), 'elektrik');
      expect(CategoryIdRegistry.matchKeys('electric'), contains('elektrik'));
    });

    test('renovation aliases to tadilat', () {
      expect(CategoryIdRegistry.canonicalKey('renovation'), 'tadilat');
    });
  });

  group('ProviderJobMatchHelpers category matching', () {
    test('electric job matches elektrik provider ids', () {
      final job = JobCard(
        id: 'job-1',
        customerId: 'customer-1',
        title: 'Elektrik',
        description: 'test',
        category: 'Elektrik',
        categoryId: 'electric',
        categoryName: 'Elektrik',
        city: 'İzmir',
        district: 'Konak',
        neighborhood: 'Akıncı',
        location: 'Akıncı, Konak, İzmir',
        createdAt: DateTime.now(),
      );
      final provider = UserModel(
        uid: 'provider-1',
        email: 'provider@test.com',
        userType: 'provider',
        isProvider: true,
        serviceIds: const ['elektrik'],
        categoryIds: const ['elektrik'],
        serviceCategories: const ['Elektrik'],
        serviceCity: 'İzmir',
        serviceDistricts: const ['Konak'],
        serviceNeighborhoods: const ['Akıncı'],
        serviceAreaObjects: const [
          {'city': 'İzmir', 'district': 'Konak', 'neighborhood': 'Akıncı'},
        ],
        providerStatus: 'approved',
        isProviderApproved: true,
        createdAt: DateTime.now(),
      );

      expect(ProviderJobMatchHelpers.doesProviderServeCategory(provider, job), isTrue);
      expect(ProviderJobMatchHelpers.doesProviderCoverJob(provider, job), isTrue);
    });
  });

  group('ServiceAvailabilityService', () {
    test('missing location returns Turkish message', () async {
      final service = ServiceAvailabilityService();
      final result = await service.checkCustomerServiceAvailability(
        city: '',
        district: '',
        categoryId: 'elektrik',
        categoryName: 'Elektrik',
      );
      expect(result.available, isFalse);
      expect(result.reasonCode, ServiceAvailabilityReasonCode.missingLocation);
    });
  });
}
