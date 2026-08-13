import 'category_marketplace_rules.dart';

/// Canonical category/service id aliases used across intake, Firestore, and seeds.
class CategoryIdRegistry {
  CategoryIdRegistry._();

  static const Map<String, String> _canonical = {
    'electric': 'elektrik',
    'elektrik': 'elektrik',
    'white_goods': 'beyaz_esya',
    'hvac': 'klima',
    'landscape': 'peyzaj',
    'renovation': 'tadilat',
    'tadilat': 'tadilat',
    // Prefer master/service ID for plumbing (home card still uses tesisat alias).
    'plumbing': 'su_tesisati',
    'su tesisati': 'su_tesisati',
    'su tesisatı': 'su_tesisati',
    'tesisat': 'su_tesisati',
    'su_tesisati': 'su_tesisati',
    'cleaning': 'temizlik',
    'temizlik': 'temizlik',
    'painting': 'boya_badana',
    'boya': 'boya_badana',
    'boya badana': 'boya_badana',
    'boya_badana': 'boya_badana',
    'installation': 'montaj',
    'montaj': 'montaj',
    'montaj_kurulum': 'montaj',
    'door_window': 'kapi_pencere',
    'kapi pencere': 'kapi_pencere',
    'kapi_pencere': 'kapi_pencere',
    'combi_heating': 'klima',
    'kombi ve klima': 'klima',
    'klima': 'klima',
    'klima_havalandirma': 'klima',
    'dogalgaz_isitma': 'klima',
    'drain_opening': 'su_tesisati',
    'gider': 'su_tesisati',
    'beyaz_esya': 'beyaz_esya',
    'beyaz esya': 'beyaz_esya',
    'peyzaj': 'peyzaj',
    'bahce_dis': 'peyzaj',
    'landscaping': 'peyzaj',
    'moving': 'nakliye',
    'nakliye': 'nakliye',
    'moloz_nakliye': 'moloz_nakliye',
    'moloz_hafriyat': 'moloz_nakliye',
    'kirim_sokum': 'kirim_sokum',
    'alci_siva': 'alci_siva',
    'su_yalitimi': 'su_yalitimi',
    'fayans_seramik': 'fayans_seramik',
    'marangoz_dolap': 'marangoz_dolap',
    'sap_zemin': 'sap_zemin',
    'demolition_removal': 'demolition_removal',
    'debris_transport': 'debris_transport',
    'pest_control': 'pest_control',
    'ilaclama': 'pest_control',
    'ilaçlama': 'pest_control',
    'hasere': 'pest_control',
    'periodic_maintenance': 'periodic_maintenance',
    'periyodik bakim': 'periodic_maintenance',
    'periyodik_bakim': 'periodic_maintenance',
    'cilingir': 'cilingir',
    'çilingir': 'cilingir',
    'anahtarci': 'cilingir',
    'su_aritma': 'su_aritma',
    'su aritma': 'su_aritma',
    'su arıtma': 'su_aritma',
    'demir_dograma': 'demir_dograma',
    'demir dograma': 'demir_dograma',
    'demir doğrama': 'demir_dograma',
  };

  static String canonicalKey(String? value) {
    final normalized = CategoryMarketplaceRules.normalizeTr(value)
        .replaceAll('/', ' ')
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();
    if (normalized.isEmpty) return normalized;
    final direct = _canonical[normalized];
    if (direct != null) return direct;
    if (normalized.contains('ilaclama') || normalized.contains('hasere')) {
      return 'pest_control';
    }
    if (normalized.contains('boya') && normalized.contains('badana')) {
      return 'boya_badana';
    }
    if (normalized.contains('kapi') && normalized.contains('pencere')) {
      return 'kapi_pencere';
    }
    if (normalized.contains('periyodik') && normalized.contains('bakim')) {
      return 'periodic_maintenance';
    }
    if (normalized.contains('su') && normalized.contains('tesisat')) {
      return 'su_tesisati';
    }
    if (normalized.contains('kombi') || normalized.contains('klima')) {
      return 'klima';
    }
    return normalized.replaceAll(' ', '_');
  }

  static List<String> matchKeys(String? value) {
    final normalized = CategoryMarketplaceRules.normalizeTr(value);
    if (normalized.isEmpty) return const [];

    final canonical = canonicalKey(normalized);
    final keys = <String>{normalized, canonical};
    for (final entry in _canonical.entries) {
      if (entry.value == canonical) {
        keys.add(entry.key);
      }
    }
    return keys.toList(growable: false);
  }

  static void addMatchKeys(Set<String> target, String? value) {
    for (final key in matchKeys(value)) {
      if (key.isNotEmpty) target.add(key);
    }
  }
}
