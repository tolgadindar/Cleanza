import '../../features/job_create/job_intake_config.dart';
import 'category_marketplace_rules.dart';
import 'service_coverage_service.dart';

enum CategoryAvailabilityBadge {
  active,
  discoveryRequired,
  unavailable,
  locationMissing,
}

class CategoryAvailabilityInfo {
  const CategoryAvailabilityInfo({
    required this.available,
    required this.requiresDiscovery,
    required this.badge,
    this.message,
    this.providerCount = 0,
    this.reasonCode = ServiceAvailabilityReasonCode.available,
  });

  final bool available;
  final bool requiresDiscovery;
  final CategoryAvailabilityBadge badge;
  final String? message;
  final int providerCount;
  final ServiceAvailabilityReasonCode reasonCode;

  String get badgeLabel {
    switch (badge) {
      case CategoryAvailabilityBadge.active:
        return 'Aktif';
      case CategoryAvailabilityBadge.discoveryRequired:
        return 'Keşif gerekli';
      case CategoryAvailabilityBadge.unavailable:
        return 'Bölgede usta yok';
      case CategoryAvailabilityBadge.locationMissing:
        return 'Yakında';
    }
  }

  static const locationMissingMessage =
      ServiceAvailabilityResult.missingLocationMessage;

  static const normalUnavailableMessage = ServiceAvailabilityResult.unavailableMessage;

  static const discoveryUnavailableMessage =
      ServiceAvailabilityResult.discoveryUnavailableMessage;
}

class CategoryAvailabilityService {
  CategoryAvailabilityService({ServiceAvailabilityService? availability})
      : _availability = availability;

  ServiceAvailabilityService? _availability;
  ServiceAvailabilityService get _service =>
      _availability ??= ServiceAvailabilityService();

  Future<CategoryAvailabilityInfo> checkCategoryAvailability({
    required String categoryName,
    String? categoryId,
    Map<String, dynamic>? categoryMetadata,
    String? serviceName,
    String? serviceId,
    required String? city,
    required String? district,
    String? neighborhood,
  }) async {
    final resolvedId = _resolveCategoryId(categoryName, categoryId);
    final resolvedServiceId =
        serviceId ?? CategoryMarketplaceRules.deriveServiceId(serviceName);
    final requiresDiscovery = CategoryMarketplaceRules.requiresDiscoveryForJob(
      categoryId: resolvedId,
      categoryName: categoryName,
      serviceId: resolvedServiceId.isEmpty ? null : resolvedServiceId,
      serviceName: serviceName,
      categoryMetadata: categoryMetadata,
    );

    final result = await _service.checkCustomerServiceAvailability(
      city: (city ?? '').trim(),
      district: (district ?? '').trim(),
      neighborhood: neighborhood?.trim(),
      categoryId: resolvedId,
      categoryName: categoryName,
      serviceId: resolvedServiceId.isEmpty ? null : resolvedServiceId,
      serviceName: serviceName,
      requiresDiscovery: requiresDiscovery,
    );

    return _mapResult(result, requiresDiscovery: requiresDiscovery);
  }

  Future<Map<String, CategoryAvailabilityInfo>> checkCategoriesForLocation({
    required List<Map<String, dynamic>> categories,
    required String? city,
    required String? district,
    String? neighborhood,
  }) async {
    final results = <String, CategoryAvailabilityInfo>{};
    for (final category in categories) {
      final name = category['name']?.toString() ?? '';
      if (name.isEmpty) continue;
      final id = _resolveCategoryId(name, category['id']?.toString());
      final info = await checkCategoryAvailability(
        categoryName: name,
        categoryId: id,
        categoryMetadata: category,
        city: city,
        district: district,
        neighborhood: neighborhood,
      );
      results[id] = info;
      results[name] = info;
    }
    return results;
  }

  CategoryAvailabilityInfo lookupAvailability(
    Map<String, CategoryAvailabilityInfo> map,
    Map<String, dynamic> category,
  ) {
    final name = category['name']?.toString() ?? '';
    final id = _resolveCategoryId(name, category['id']?.toString());
    return map[id] ??
        map[name] ??
        const CategoryAvailabilityInfo(
          available: false,
          requiresDiscovery: false,
          badge: CategoryAvailabilityBadge.locationMissing,
          message: CategoryAvailabilityInfo.locationMissingMessage,
          reasonCode: ServiceAvailabilityReasonCode.missingLocation,
        );
  }

  CategoryAvailabilityInfo _mapResult(
    ServiceAvailabilityResult result, {
    required bool requiresDiscovery,
  }) {
    switch (result.reasonCode) {
      case ServiceAvailabilityReasonCode.available:
        return CategoryAvailabilityInfo(
          available: true,
          requiresDiscovery: requiresDiscovery,
          badge: requiresDiscovery
              ? CategoryAvailabilityBadge.discoveryRequired
              : CategoryAvailabilityBadge.active,
          providerCount: result.matchedProviderCount,
          reasonCode: result.reasonCode,
        );
      case ServiceAvailabilityReasonCode.missingLocation:
        return CategoryAvailabilityInfo(
          available: false,
          requiresDiscovery: requiresDiscovery,
          badge: CategoryAvailabilityBadge.locationMissing,
          message: result.message ?? CategoryAvailabilityInfo.locationMissingMessage,
          reasonCode: result.reasonCode,
        );
      case ServiceAvailabilityReasonCode.noDiscoveryProvider:
        return CategoryAvailabilityInfo(
          available: false,
          requiresDiscovery: true,
          badge: CategoryAvailabilityBadge.unavailable,
          message: result.message ?? CategoryAvailabilityInfo.discoveryUnavailableMessage,
          reasonCode: result.reasonCode,
        );
      case ServiceAvailabilityReasonCode.noProvider:
      case ServiceAvailabilityReasonCode.missingCategory:
        return CategoryAvailabilityInfo(
          available: false,
          requiresDiscovery: requiresDiscovery,
          badge: CategoryAvailabilityBadge.unavailable,
          message: result.message ?? CategoryAvailabilityInfo.normalUnavailableMessage,
          reasonCode: result.reasonCode,
        );
    }
  }

  String _resolveCategoryId(String categoryName, String? categoryId) {
    final trimmed = categoryId?.trim();
    if (trimmed != null && trimmed.isNotEmpty) return trimmed;
    try {
      return JobIntakeConfig.resolveCategory(categoryName).id;
    } catch (_) {
      return CategoryMarketplaceRules.normalizeTr(categoryName);
    }
  }
}
