import '../../models/address_model.dart';

/// Maps server callable address payloads to [AddressModel].
class CustomerSavedAddressMapper {
  static AddressModel fromCallableMap(
    Map<String, dynamic> raw, {
    bool isDefault = false,
  }) {
    final id = raw['addressId']?.toString() ?? raw['id']?.toString() ?? '';
    return AddressModel(
      id: id,
      title: raw['label']?.toString() ?? raw['title']?.toString() ?? 'Adres',
      fullAddress: raw['fullAddress']?.toString() ?? '',
      city: raw['city']?.toString() ?? '',
      district: raw['district']?.toString() ?? '',
      neighborhood: raw['neighborhood']?.toString(),
      isDefault: isDefault,
    );
  }

  static bool isActive(Map<String, dynamic> raw) =>
      (raw['status']?.toString() ?? 'active') == 'active';

  static bool isArchived(Map<String, dynamic> raw) =>
      raw['status']?.toString() == 'archived';

  static Map<String, dynamic> toUpsertPayload({
    required String label,
    required String city,
    required String district,
    String? neighborhood,
    required String fullAddress,
    String? street,
    String? buildingNo,
  }) {
    return {
      'label': label,
      'city': city,
      'district': district,
      if (neighborhood != null && neighborhood.isNotEmpty)
        'neighborhood': neighborhood,
      'fullAddress': fullAddress,
      if (street != null && street.isNotEmpty) 'street': street,
      if (buildingNo != null && buildingNo.isNotEmpty) 'buildingNo': buildingNo,
    };
  }

  static bool matchesUserProfile(
    AddressModel address,
    String? city,
    String? district,
    String? line,
  ) {
    final c = (city ?? '').trim().toLowerCase();
    final d = (district ?? '').trim().toLowerCase();
    final a = (line ?? '').trim().toLowerCase();
    if (c.isEmpty || d.isEmpty) return false;
    return address.city.trim().toLowerCase() == c &&
        address.district.trim().toLowerCase() == d &&
        (a.isEmpty || address.fullAddress.trim().toLowerCase() == a);
  }
}
