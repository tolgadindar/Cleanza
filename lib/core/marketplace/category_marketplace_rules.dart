class CategoryMarketplaceRules {
  CategoryMarketplaceRules._();

  static const discoveryDiscoveryMessage =
      'Bu iş için önce keşif gereklidir. Keşif sonrası uygun ustalardan teklif alınacaktır.';

  static const discoveryRequiredCategories = {
    'tadilat',
    'komple tadilat',
    'elektrik tesisat yenileme',
    'su tesisati yenileme',
    'su tesisatı yenileme',
    'boya badana',
  };

  static const discoveryRequiredCategoryIds = {
    'tadilat',
    'renovation',
    'komple_tadilat',
    'komple-tadilat',
  };

  static const discoveryRequiredServiceIds = {
    'komple_tadilat',
    'komple-tadilat',
    'banyo_tadilati',
    'mutfak_tadilati',
    'tam_tadilat',
  };

  static bool requiresDiscoveryForCategoryName(String? categoryName) {
    if (categoryName == null || categoryName.trim().isEmpty) return false;
    final normalized = normalizeTr(categoryName);
    if (discoveryRequiredCategories.contains(normalized)) return true;
    return normalized.contains('tadilat') || normalized.contains('komple');
  }

  static bool requiresDiscoveryForJob({
    String? categoryId,
    String? categoryName,
    String? serviceId,
    String? serviceName,
    Map<String, dynamic>? categoryMetadata,
  }) {
    if (categoryMetadata != null && categoryMetadata['requiresDiscovery'] == true) {
      return true;
    }

    final normalizedCategoryId = normalizeTr(categoryId);
    if (normalizedCategoryId.isNotEmpty &&
        discoveryRequiredCategoryIds.contains(normalizedCategoryId)) {
      return true;
    }

    final normalizedServiceId = normalizeTr(serviceId);
    if (normalizedServiceId.isNotEmpty &&
        discoveryRequiredServiceIds.contains(normalizedServiceId)) {
      return true;
    }

    if (requiresDiscoveryForCategoryName(categoryName)) return true;

    final normalizedServiceName = normalizeTr(serviceName);
    if (normalizedServiceName.contains('tadilat') ||
        normalizedServiceName.contains('komple')) {
      return true;
    }

    return false;
  }

  static bool requiresDiscoveryFromMetadata(Map<String, dynamic>? category) {
    if (category == null) return false;
    if (category['requiresDiscovery'] == true) return true;
    final name = category['name']?.toString();
    final id = category['id']?.toString();
    return requiresDiscoveryForJob(
      categoryId: id,
      categoryName: name,
      categoryMetadata: category,
    );
  }

  static String deriveServiceId(String? serviceName) {
    final normalized = normalizeTr(serviceName);
    if (normalized.isEmpty) return '';
    return normalized.replaceAll(RegExp(r'[^a-z0-9]+'), '_').replaceAll(RegExp(r'_+'), '_');
  }

  static String normalizeTr(String? value) {
    if (value == null) return '';
    return value
        .trim()
        .toLowerCase()
        .replaceAll('ı', 'i')
        .replaceAll('İ', 'i')
        .replaceAll('I', 'i')
        .replaceAll('ş', 's')
        .replaceAll('Ş', 's')
        .replaceAll('ğ', 'g')
        .replaceAll('Ğ', 'g')
        .replaceAll('ü', 'u')
        .replaceAll('Ü', 'u')
        .replaceAll('ö', 'o')
        .replaceAll('Ö', 'o')
        .replaceAll('ç', 'c')
        .replaceAll('Ç', 'c');
  }
}

class ProviderServiceLimits {
  ProviderServiceLimits._();

  static const maxServiceCategories = 3;
  static const limitMessage = 'En fazla 3 hizmet alanı seçebilirsiniz.';
}
