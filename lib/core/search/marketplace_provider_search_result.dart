/// Privacy-safe provider search result from `searchMarketplaceProviders`.
class MarketplaceProviderSearchResult {
  const MarketplaceProviderSearchResult({
    required this.providerId,
    required this.displayName,
    this.profession,
    this.categories = const [],
    this.city,
    this.district,
    this.rating,
    this.reviewCount = 0,
  });

  factory MarketplaceProviderSearchResult.fromMap(Map<String, dynamic> map) {
    return MarketplaceProviderSearchResult(
      providerId: map['providerId']?.toString() ?? '',
      displayName: map['displayName']?.toString() ?? 'Usta',
      profession: map['profession']?.toString(),
      categories: map['categories'] is List
          ? (map['categories'] as List).map((e) => e.toString()).toList()
          : const [],
      city: map['city']?.toString(),
      district: map['district']?.toString(),
      rating: (map['rating'] as num?)?.toDouble(),
      reviewCount: (map['reviewCount'] as num?)?.toInt() ?? 0,
    );
  }

  final String providerId;
  final String displayName;
  final String? profession;
  final List<String> categories;
  final String? city;
  final String? district;
  final double? rating;
  final int reviewCount;

  /// Ensures no private fields are present in navigation args.
  Map<String, dynamic> toSafeNavigationArgs() => {
    'providerId': providerId,
    'displayName': displayName,
    if (profession != null) 'profession': profession,
  };
}

class MarketplaceCategorySearchResult {
  const MarketplaceCategorySearchResult({
    required this.categoryId,
    required this.title,
  });

  factory MarketplaceCategorySearchResult.fromMap(Map<String, dynamic> map) {
    return MarketplaceCategorySearchResult(
      categoryId: map['categoryId']?.toString() ?? '',
      title: map['title']?.toString() ?? '',
    );
  }

  final String categoryId;
  final String title;
}
