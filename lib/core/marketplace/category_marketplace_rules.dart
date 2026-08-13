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
    'boya_badana',
    'painting',
  };

  static const discoveryRequiredServiceIds = {
    'komple_tadilat',
    'komple-tadilat',
    'banyo_tadilati',
    'mutfak_tadilati',
    'tam_tadilat',
  };

  /// Küçük tadilat/tamir — "tadilat" kelimesi geçse bile keşif/proje değildir.
  static bool isDirectSmallRepair({
    String? categoryId,
    String? categoryName,
    String? serviceId,
    String? serviceName,
  }) {
    for (final raw in [categoryId, serviceId]) {
      final id = normalizeTr(raw).replaceAll(' ', '_');
      if (id.isEmpty) continue;
      if (id == 'kucuk_tadilat' ||
          id == 'kucuk_tamir' ||
          id.startsWith('kucuk_tadilat') ||
          id.startsWith('kucuk_tamir')) {
        return true;
      }
    }
    for (final raw in [categoryName, serviceName]) {
      final n = normalizeTr(raw);
      if (n.isEmpty) continue;
      if (n.contains('kucuk tadilat') ||
          n.contains('kucuk tamir') ||
          n.contains('kucuk tamirat') ||
          n == 'kucuk tamir') {
        return true;
      }
    }
    return false;
  }

  static bool requiresDiscoveryForCategoryName(String? categoryName) {
    if (categoryName == null || categoryName.trim().isEmpty) return false;
    final normalized = normalizeTr(categoryName);
    if (isDirectSmallRepair(categoryName: categoryName)) return false;
    if (discoveryRequiredCategories.contains(normalized)) return true;
    // Yapılandırılmış eşleşme — her "tadilat" içeren metin keşif değildir.
    if (normalized == 'tadilat' ||
        normalized.contains('komple tadilat') ||
        normalized.contains('banyo tadilat') ||
        normalized.contains('mutfak tadilat') ||
        (normalized.contains('tadilat') &&
            !normalized.contains('kucuk') &&
            (normalized.contains('komple') ||
                normalized.contains('banyo') ||
                normalized.contains('mutfak') ||
                normalized.contains('daire') ||
                normalized.contains('yenileme')))) {
      return true;
    }
    return false;
  }

  static bool requiresDiscoveryForJob({
    String? categoryId,
    String? categoryName,
    String? serviceId,
    String? serviceName,
    Map<String, dynamic>? categoryMetadata,
  }) {
    if (isDirectSmallRepair(
      categoryId: categoryId,
      categoryName: categoryName,
      serviceId: serviceId,
      serviceName: serviceName,
    )) {
      return false;
    }

    if (categoryMetadata != null &&
        categoryMetadata['requiresDiscovery'] == true) {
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
    if (normalizedServiceName.isEmpty) return false;
    if (isDirectSmallRepair(serviceName: serviceName)) return false;
    if (normalizedServiceName.contains('dekoratif boya')) return true;
    if (discoveryRequiredServiceIds.contains(deriveServiceId(serviceName)) ||
        normalizedServiceName == 'tadilat' ||
        normalizedServiceName.contains('komple tadilat') ||
        normalizedServiceName.contains('banyo tadilat') ||
        normalizedServiceName.contains('mutfak tadilat')) {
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
    return normalized
        .replaceAll(RegExp(r'[^a-z0-9]+'), '_')
        .replaceAll(RegExp(r'_+'), '_');
  }

  static String normalizeTr(String? value) {
    if (value == null) return '';
    return value
        .trim()
        .toLowerCase()
        .replaceAll('/', ' ')
        .replaceAll(RegExp(r'\s+'), ' ')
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
