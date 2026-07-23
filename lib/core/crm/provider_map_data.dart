class AdminProviderMapItem {
  const AdminProviderMapItem({
    required this.id,
    required this.displayName,
    required this.maskedEmail,
    required this.maskedPhone,
    required this.serviceCity,
    required this.serviceDistricts,
    required this.serviceNeighborhoods,
    required this.primaryCategory,
    required this.serviceCategories,
    required this.providerStatus,
    required this.availableNow,
    required this.emergencyCapable,
    required this.activeJobCount,
    required this.capacityRemaining,
    required this.providerTier,
    required this.rating,
    required this.documentsValid,
    required this.avgResponseMinutes,
    this.centroidLat,
    this.centroidLng,
  });

  final String id;
  final String displayName;
  final String maskedEmail;
  final String maskedPhone;
  final String serviceCity;
  final List<String> serviceDistricts;
  final List<String> serviceNeighborhoods;
  final String primaryCategory;
  final List<String> serviceCategories;
  final String providerStatus;
  final bool availableNow;
  final bool emergencyCapable;
  final int activeJobCount;
  final int capacityRemaining;
  final String providerTier;
  final double rating;
  final bool documentsValid;
  final int avgResponseMinutes;
  final double? centroidLat;
  final double? centroidLng;

  bool get hasSafeCentroid => centroidLat != null && centroidLng != null;

  factory AdminProviderMapItem.fromMap(Map<String, dynamic> map) {
    if (map.containsKey('address') ||
        map.containsKey('location') ||
        map.containsKey('iban') ||
        map.containsKey('taxNumber')) {
      throw const FormatException('Harita projeksiyonu güvenli değil.');
    }
    List<String> list(String key) =>
        (map[key] as List? ?? const []).map((e) => e.toString()).toList();
    return AdminProviderMapItem(
      id: map['id']?.toString() ?? '',
      displayName: map['displayName']?.toString() ?? '',
      maskedEmail: map['maskedEmail']?.toString() ?? '',
      maskedPhone: map['maskedPhone']?.toString() ?? '',
      serviceCity: map['serviceCity']?.toString() ?? '',
      serviceDistricts: list('serviceDistricts'),
      serviceNeighborhoods: list('serviceNeighborhoods'),
      primaryCategory: map['primaryCategory']?.toString() ?? '',
      serviceCategories: list('serviceCategories'),
      providerStatus: map['providerStatus']?.toString() ?? '',
      availableNow: map['availableNow'] == true,
      emergencyCapable: map['emergencyCapable'] == true,
      activeJobCount: (map['activeJobCount'] as num?)?.toInt() ?? 0,
      capacityRemaining: (map['capacityRemaining'] as num?)?.toInt() ?? 0,
      providerTier: map['providerTier']?.toString() ?? '',
      rating: (map['rating'] as num?)?.toDouble() ?? 0,
      documentsValid: map['documentsValid'] == true,
      avgResponseMinutes: (map['avgResponseMinutes'] as num?)?.toInt() ?? 0,
      centroidLat: (map['centroidLat'] as num?)?.toDouble(),
      centroidLng: (map['centroidLng'] as num?)?.toDouble(),
    );
  }
}

class AdminProviderMapResult {
  const AdminProviderMapResult({
    required this.providers,
    required this.coverage,
    required this.limit,
  });

  final List<AdminProviderMapItem> providers;
  final Map<String, dynamic> coverage;
  final int limit;

  factory AdminProviderMapResult.fromMap(Map<String, dynamic> map) {
    if (map['bounded'] != true) {
      throw const FormatException('Sınırsız harita sorgusu reddedildi.');
    }
    return AdminProviderMapResult(
      providers: (map['providers'] as List? ?? const [])
          .map(
            (e) => AdminProviderMapItem.fromMap(
              Map<String, dynamic>.from(e as Map),
            ),
          )
          .toList(),
      coverage: Map<String, dynamic>.from(map['coverage'] as Map? ?? const {}),
      limit: (map['limit'] as num?)?.toInt() ?? 0,
    );
  }
}
