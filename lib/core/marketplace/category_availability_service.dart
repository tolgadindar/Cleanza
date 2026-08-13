import '../../features/job_create/job_intake_config.dart';
import 'category_marketplace_rules.dart';
import 'service_availability_response.dart';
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

  static const normalUnavailableMessage =
      ServiceAvailabilityResult.unavailableMessage;

  static const discoveryUnavailableMessage =
      ServiceAvailabilityResult.discoveryUnavailableMessage;
}

class CategoryAvailabilityService {
  CategoryAvailabilityService({ServiceAvailabilityService? availability})
    : _availability = availability;

  ServiceAvailabilityService? _availability;
  final Map<String, _AvailabilityCacheEntry> _cache = {};
  final Map<String, Future<CategoryAvailabilityInfo>> _inFlight = {};
  static const _cacheTtl = Duration(seconds: 45);

  ServiceAvailabilityService get _service =>
      _availability ??= ServiceAvailabilityService();

  void clearSessionCache() {
    _cache.clear();
    _inFlight.clear();
  }

  Future<CategoryAvailabilityInfo> checkCategoryAvailability({
    required String categoryName,
    String? categoryId,
    Map<String, dynamic>? categoryMetadata,
    String? serviceName,
    String? serviceId,
    required String? city,
    required String? district,
    String? neighborhood,
    bool? requiresDiscoveryOverride,
  }) async {
    final resolvedId = _resolveCategoryId(categoryName, categoryId);
    final resolvedServiceId =
        serviceId ?? CategoryMarketplaceRules.deriveServiceId(serviceName);
    final requiresDiscovery =
        requiresDiscoveryOverride ??
        CategoryMarketplaceRules.requiresDiscoveryForJob(
          categoryId: resolvedId,
          categoryName: categoryName,
          serviceId: resolvedServiceId.isEmpty ? null : resolvedServiceId,
          serviceName: serviceName,
          categoryMetadata: categoryMetadata,
        );

    final trimmedCity = (city ?? '').trim();
    final trimmedDistrict = (district ?? '').trim();
    if (trimmedCity.isEmpty || trimmedDistrict.isEmpty) {
      return CategoryAvailabilityInfo(
        available: false,
        requiresDiscovery: requiresDiscovery,
        badge: CategoryAvailabilityBadge.locationMissing,
        message: CategoryAvailabilityInfo.locationMissingMessage,
        reasonCode: ServiceAvailabilityReasonCode.missingLocation,
      );
    }

    final cacheKey = [
      resolvedId,
      resolvedServiceId,
      trimmedCity.toLowerCase(),
      trimmedDistrict.toLowerCase(),
      (neighborhood ?? '').trim().toLowerCase(),
      requiresDiscovery,
    ].join('|');

    final cached = _cache[cacheKey];
    if (cached != null && DateTime.now().difference(cached.at) < _cacheTtl) {
      return cached.info;
    }

    final pending = _inFlight[cacheKey];
    if (pending != null) {
      return pending;
    }

    final future = _fetchAvailability(
      categoryName: categoryName,
      resolvedId: resolvedId,
      resolvedServiceId: resolvedServiceId,
      serviceName: serviceName,
      trimmedCity: trimmedCity,
      trimmedDistrict: trimmedDistrict,
      neighborhood: neighborhood,
      requiresDiscovery: requiresDiscovery,
    );
    _inFlight[cacheKey] = future;
    try {
      final info = await future;
      _cache[cacheKey] = _AvailabilityCacheEntry(info, DateTime.now());
      return info;
    } finally {
      _inFlight.remove(cacheKey);
    }
  }

  Future<CategoryAvailabilityInfo> _fetchAvailability({
    required String categoryName,
    required String resolvedId,
    required String resolvedServiceId,
    required String? serviceName,
    required String trimmedCity,
    required String trimmedDistrict,
    required String? neighborhood,
    required bool requiresDiscovery,
  }) async {
    final result = await _service.checkCustomerServiceAvailability(
      city: trimmedCity,
      district: trimmedDistrict,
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
    final effectiveRequiresDiscovery =
        result.requiresDiscovery || requiresDiscovery;
    final reason = result.reasonCode;
    final available = reason == ServiceAvailabilityReasonCode.available
        ? true
        : result.available;

    switch (reason) {
      case ServiceAvailabilityReasonCode.available:
        return CategoryAvailabilityInfo(
          available: true,
          requiresDiscovery: effectiveRequiresDiscovery,
          badge: effectiveRequiresDiscovery
              ? CategoryAvailabilityBadge.discoveryRequired
              : CategoryAvailabilityBadge.active,
          providerCount: result.matchedProviderCount,
          reasonCode: reason,
        );
      case ServiceAvailabilityReasonCode.missingLocation:
        return CategoryAvailabilityInfo(
          available: false,
          requiresDiscovery: effectiveRequiresDiscovery,
          badge: CategoryAvailabilityBadge.locationMissing,
          message:
              result.message ?? CategoryAvailabilityInfo.locationMissingMessage,
          reasonCode: reason,
        );
      case ServiceAvailabilityReasonCode.noDiscoveryProvider:
        return CategoryAvailabilityInfo(
          available: false,
          requiresDiscovery: true,
          badge: CategoryAvailabilityBadge.unavailable,
          message:
              result.message ??
              CategoryAvailabilityInfo.discoveryUnavailableMessage,
          reasonCode: reason,
        );
      case ServiceAvailabilityReasonCode.callableUnavailable:
        return CategoryAvailabilityInfo(
          available: false,
          requiresDiscovery: effectiveRequiresDiscovery,
          badge: CategoryAvailabilityBadge.unavailable,
          message:
              result.message ??
              ServiceAvailabilityResponse.technicalUnavailableMessage,
          reasonCode: reason,
        );
      case ServiceAvailabilityReasonCode.noProvider:
      case ServiceAvailabilityReasonCode.missingCategory:
      case ServiceAvailabilityReasonCode.marketClosed:
        return CategoryAvailabilityInfo(
          available: available,
          requiresDiscovery: effectiveRequiresDiscovery,
          badge: CategoryAvailabilityBadge.unavailable,
          message:
              result.message ??
              CategoryAvailabilityInfo.normalUnavailableMessage,
          reasonCode: reason,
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

class _AvailabilityCacheEntry {
  const _AvailabilityCacheEntry(this.info, this.at);

  final CategoryAvailabilityInfo info;
  final DateTime at;
}
