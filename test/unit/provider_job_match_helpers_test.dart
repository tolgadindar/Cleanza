import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/provider_job_match_helpers.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';

JobCard _job({
  String category = 'Elektrik',
  String? categoryId,
  String? serviceId,
  String? city,
  String? district,
  String? neighborhood,
  String? location,
}) {
  return JobCard(
    id: 'job-1',
    customerId: 'customer-1',
    title: 'Elektrik arızası',
    description: 'Test',
    category: category,
    categoryId: categoryId,
    serviceId: serviceId,
    city: city,
    district: district,
    neighborhood: neighborhood,
    location: location ?? 'Konak, İzmir',
    createdAt: DateTime.now(),
  );
}

UserModel _provider({
  List<String>? serviceCategories,
  List<String>? serviceIds,
  String? serviceCity,
  List<String>? serviceDistricts,
  List<String>? serviceAreas,
  String? city,
  String? district,
}) {
  return UserModel(
    uid: 'provider-1',
    email: 'provider@test.com',
    userType: 'provider',
    createdAt: DateTime(2024),
    isProvider: true,
    providerStatus: 'approved',
    isProviderApproved: true,
    serviceCategories: serviceCategories,
    serviceIds: serviceIds,
    serviceCity: serviceCity,
    serviceDistricts: serviceDistricts,
    serviceAreas: serviceAreas,
    city: city,
    district: district,
  );
}

void main() {
  group('ProviderJobMatchHelpers', () {
    test('matches category by serviceIds', () {
      final provider = _provider(serviceIds: const ['elektrik']);
      final job = _job(category: 'Elektrik', categoryId: 'elektrik');
      expect(ProviderJobMatchHelpers.doesProviderServeCategory(provider, job), isTrue);
    });

    test('matches category with Turkish normalization', () {
      final provider = _provider(serviceCategories: const ['Su Tesisatı']);
      final job = _job(category: 'su tesisati');
      expect(ProviderJobMatchHelpers.doesProviderServeCategory(provider, job), isTrue);
    });

    test('matches location by district when neighborhood missing on job', () {
      final provider = _provider(
        serviceCity: 'İzmir',
        serviceDistricts: const ['Konak'],
      );
      final job = _job(
        city: 'İzmir',
        district: 'Konak',
        neighborhood: null,
        location: 'Konak, İzmir',
      );
      expect(ProviderJobMatchHelpers.doesProviderCoverJob(provider, job), isTrue);
    });

    test('matches location parsed from legacy location string', () {
      final provider = _provider(
        city: 'İzmir',
        district: 'Konak',
      );
      final job = _job(
        city: null,
        district: null,
        neighborhood: null,
        location: 'Alsancak, Konak, İzmir',
      );
      expect(ProviderJobMatchHelpers.doesProviderCoverJob(provider, job), isTrue);
    });

    test('matches provider serviceAreas neighborhood labels', () {
      final provider = _provider(
        serviceCity: 'İzmir',
        serviceAreas: const ['Alsancak', 'Göztepe'],
      );
      final job = _job(
        city: 'İzmir',
        district: 'Konak',
        neighborhood: 'Alsancak',
        location: 'Alsancak, Konak, İzmir',
      );
      expect(ProviderJobMatchHelpers.doesProviderCoverJob(provider, job), isTrue);
    });

    test(
      'covers a job in a different district of the same city (city-wide coverage)',
      () {
        final provider = _provider(
          serviceCity: 'İzmir',
          serviceDistricts: const ['Bornova'],
        );
        final job = _job(
          city: 'İzmir',
          district: 'Konak',
          neighborhood: 'Kahramanlar',
          location: 'Kahramanlar, Konak, İzmir',
        );
        expect(ProviderJobMatchHelpers.doesProviderCoverJob(provider, job), isTrue);
      },
    );

    test('an İstanbul/Fatih usta does not cover the Fatih area of İzmir', () {
      final provider = _provider(
        serviceCity: 'İstanbul',
        serviceDistricts: const ['Fatih'],
        serviceAreas: const ['İstanbul/Fatih'],
      );
      final izmir = _job(
        city: 'İzmir',
        district: 'Gaziemir',
        neighborhood: 'Fatih',
        location: 'Fatih, Gaziemir, İzmir',
      );
      final istanbul = _job(
        city: 'İstanbul',
        district: 'Kadıköy',
        neighborhood: 'Moda',
        location: 'Moda, Kadıköy, İstanbul',
      );
      expect(ProviderJobMatchHelpers.doesProviderCoverJob(provider, izmir), isFalse);
      expect(ProviderJobMatchHelpers.doesProviderCoverJob(provider, istanbul), isTrue);
    });

    test('does not cover a job in a different city', () {
      final provider = _provider(
        serviceCity: 'İzmir',
        serviceDistricts: const ['Konak'],
      );
      final job = _job(
        city: 'Ankara',
        district: 'Çankaya',
        location: 'Çankaya, Ankara',
      );
      expect(ProviderJobMatchHelpers.doesProviderCoverJob(provider, job), isFalse);
    });
  });
}
