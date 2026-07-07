import 'category_marketplace_rules.dart';

/// Canonical category/service id aliases used across intake, Firestore, and seeds.
class CategoryIdRegistry {
  CategoryIdRegistry._();

  static const Map<String, String> _canonical = {
    'electric': 'elektrik',
    'elektrik': 'elektrik',
    'renovation': 'tadilat',
    'tadilat': 'tadilat',
    'plumbing': 'tesisat',
    'su tesisati': 'tesisat',
    'su tesisatı': 'tesisat',
    'tesisat': 'tesisat',
    'cleaning': 'temizlik',
    'temizlik': 'temizlik',
    'painting': 'boya',
    'boya': 'boya',
    'boya badana': 'boya',
    'installation': 'montaj',
    'montaj': 'montaj',
    'door_window': 'kapi_pencere',
    'kapi pencere': 'kapi_pencere',
    'combi_heating': 'klima',
    'kombi ve klima': 'klima',
    'klima': 'klima',
    'drain_opening': 'gider',
    'gider': 'gider',
    'beyaz_esya': 'beyaz_esya',
    'beyaz esya': 'beyaz_esya',
    'peyzaj': 'peyzaj',
    'moving': 'nakliye',
    'nakliye': 'nakliye',
    'pest_control': 'ilaclama',
    'ilaclama': 'ilaclama',
  };

  static String canonicalKey(String? value) {
    final normalized = CategoryMarketplaceRules.normalizeTr(value);
    if (normalized.isEmpty) return normalized;
    return _canonical[normalized] ?? normalized;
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
