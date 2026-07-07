import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/category_availability_service.dart';
import 'package:cleanza/core/marketplace/category_marketplace_rules.dart';
import 'package:cleanza/core/marketplace/service_coverage_service.dart';

void main() {
  group('ServiceAvailabilityService', () {
    test('returns missing location when city/district absent', () async {
      final service = ServiceAvailabilityService();
      final result = await service.checkServiceAvailability(
        city: '',
        district: '',
        categoryId: 'elektrik',
        categoryName: 'Elektrik',
        requiresDiscovery: false,
      );
      expect(result.available, isFalse);
      expect(result.reasonCode, ServiceAvailabilityReasonCode.missingLocation);
      expect(result.message, ServiceAvailabilityResult.missingLocationMessage);
    });

    test('returns missing category when category fields empty', () async {
      final service = ServiceAvailabilityService();
      final result = await service.checkServiceAvailability(
        city: 'İzmir',
        district: 'Konak',
        categoryId: '',
        categoryName: '',
        requiresDiscovery: false,
      );
      expect(result.available, isFalse);
      expect(result.reasonCode, ServiceAvailabilityReasonCode.missingCategory);
    });
  });

  group('CategoryAvailabilityService', () {
    test('Tadilat is discovery-required by category id', () {
      expect(
        CategoryMarketplaceRules.requiresDiscoveryForJob(
          categoryId: 'renovation',
          categoryName: 'Tadilat',
        ),
        isTrue,
      );
    });

    test('returns location missing when city/district absent', () async {
      final service = CategoryAvailabilityService();
      final result = await service.checkCategoryAvailability(
        categoryName: 'Elektrik',
        categoryId: 'elektrik',
        city: null,
        district: null,
      );
      expect(result.available, isFalse);
      expect(result.badge, CategoryAvailabilityBadge.locationMissing);
      expect(result.message, CategoryAvailabilityInfo.locationMissingMessage);
    });
  });
}
