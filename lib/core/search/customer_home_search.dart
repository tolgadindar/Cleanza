import 'turkish_search.dart';

/// Local category filtering for customer home search.
/// Provider eligibility is server-authoritative via [searchMarketplaceProviders].
class CustomerHomeSearchFilter {
  const CustomerHomeSearchFilter(this.query);

  final String query;

  static const canonicalCategoryTitles = <String, List<String>>{
    'pest_control': ['ilaçlama', 'ilaclama', 'pest', 'haşere', 'hasere'],
    'periodic_maintenance': [
      'periyodik bakım',
      'periyodik bakim',
      'bakım',
      'bakim',
      'maintenance',
    ],
  };

  bool get isActive => query.trim().length >= 2;

  bool matchesCategory(Map<String, dynamic> category) {
    final name = category['name']?.toString() ?? '';
    final id = category['id']?.toString() ?? '';
    if (TurkishSearch.matches(query, name)) return true;
    if (id.isNotEmpty && TurkishSearch.matches(query, id)) return true;
    for (final entry in canonicalCategoryTitles.entries) {
      if (id == entry.key) {
        return entry.value.any((alias) => TurkishSearch.matches(query, alias));
      }
      if (entry.value.any((alias) => TurkishSearch.matches(query, alias))) {
        if (TurkishSearch.matches(name, entry.value.first) || id == entry.key) {
          return true;
        }
      }
    }
    return false;
  }

  List<Map<String, dynamic>> filterCategories(
    List<Map<String, dynamic>> categories,
  ) {
    if (!isActive) return categories;
    final filtered = categories.where(matchesCategory).toList();
    final existingIds = filtered
        .map((c) => c['id']?.toString())
        .whereType<String>()
        .toSet();
    for (final entry in canonicalCategoryTitles.entries) {
      if (!entry.value.any((alias) => TurkishSearch.matches(query, alias)))
        continue;
      if (existingIds.contains(entry.key)) continue;
      filtered.add({
        'id': entry.key,
        'name': entry.key == 'pest_control' ? 'İlaçlama' : 'Periyodik Bakım',
        'icon': entry.key == 'pest_control'
            ? 'bug_report_outlined'
            : 'event_repeat_outlined',
      });
    }
    return filtered;
  }
}
