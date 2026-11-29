/// Search over the customer category catalog down to its sub-titles
/// (category > service type, e.g. "Elektrik" > "Priz / Anahtar").
///
/// Pure Dart on purpose: the "Kategoriler" tab only renders what this returns.
library;

/// Orders [list] by the position of each category name in [defaults] (the
/// canonical, most-used-first order); unknown categories keep their relative
/// order after the known ones. Firestore returns categories sorted by name,
/// which would otherwise put "Beyaz Eşya" before "Temizlik" on the home grid.
List<Map<String, dynamic>> orderHomeCategories(
  List<Map<String, dynamic>> list,
  List<Map<String, dynamic>> defaults,
) {
  String key(Map<String, dynamic> c) =>
      foldCategorySearchText('${c['name'] ?? ''}');
  final rank = <String, int>{};
  for (var i = 0; i < defaults.length; i++) {
    rank.putIfAbsent(key(defaults[i]), () => i);
  }
  final indexed = [for (var i = 0; i < list.length; i++) (i, list[i])];
  indexed.sort((a, b) {
    final ra = rank[key(a.$2)] ?? defaults.length + a.$1;
    final rb = rank[key(b.$2)] ?? defaults.length + b.$1;
    return ra.compareTo(rb);
  });
  return [for (final e in indexed) e.$2];
}

/// One category with the sub-titles a customer can pick inside it.
class CategoryCatalogEntry {
  const CategoryCatalogEntry({
    required this.category,
    required this.name,
    required this.subtitles,
  });

  /// The raw category map (same shape the home grid passes to `_openCategory`).
  final Map<String, dynamic> category;
  final String name;
  final List<String> subtitles;
}

/// A category that matched the query, with the sub-titles that matched it.
class CategorySearchHit {
  const CategorySearchHit({
    required this.entry,
    required this.matchedSubtitles,
    required this.nameMatches,
  });

  final CategoryCatalogEntry entry;
  final List<String> matchedSubtitles;
  final bool nameMatches;
}

/// Turkish-aware folding: "İ"/"I"/"ı" -> i, ş/ğ/ü/ö/ç -> ascii, so "kombı",
/// "KOMBİ" and "kombi" all find the same entry. `toLowerCase()` alone turns
/// "İ" into "i" + a combining dot, which breaks substring matching.
String foldCategorySearchText(String? value) {
  if (value == null) return '';
  return value
      .replaceAll('İ', 'i')
      .replaceAll('I', 'i')
      .replaceAll('ı', 'i')
      .toLowerCase()
      .replaceAll('̇', '')
      .replaceAll('ş', 's')
      .replaceAll('ğ', 'g')
      .replaceAll('ü', 'u')
      .replaceAll('ö', 'o')
      .replaceAll('ç', 'c')
      .replaceAll(RegExp(r'[/\-–_.,()]+'), ' ')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();
}

/// Returns the entries that match every word of [query] (a word may match the
/// category name or any of its sub-titles). An empty query returns every entry
/// unchanged, in the given order, with no highlighted sub-titles.
List<CategorySearchHit> searchCategoryCatalog(
  List<CategoryCatalogEntry> entries,
  String query,
) {
  final tokens = foldCategorySearchText(
    query,
  ).split(' ').where((t) => t.isNotEmpty).toList();
  if (tokens.isEmpty) {
    return [
      for (final e in entries)
        CategorySearchHit(
          entry: e,
          matchedSubtitles: const [],
          nameMatches: false,
        ),
    ];
  }

  final hits = <CategorySearchHit>[];
  for (final entry in entries) {
    final name = foldCategorySearchText(entry.name);
    final foldedSubtitles = [
      for (final s in entry.subtitles) foldCategorySearchText(s),
    ];
    final haystack = '$name ${foldedSubtitles.join(' ')}';
    if (!tokens.every(haystack.contains)) continue;

    final matched = <String>[
      for (var i = 0; i < entry.subtitles.length; i++)
        if (tokens.any(foldedSubtitles[i].contains)) entry.subtitles[i],
    ];
    hits.add(
      CategorySearchHit(
        entry: entry,
        matchedSubtitles: matched,
        nameMatches: tokens.any(name.contains),
      ),
    );
  }

  // Name matches first (a category the customer named directly), then those
  // found only through a sub-title; ties keep the catalog order.
  final indexed = [for (var i = 0; i < hits.length; i++) (i, hits[i])];
  indexed.sort((a, b) {
    final byName = (b.$2.nameMatches ? 1 : 0) - (a.$2.nameMatches ? 1 : 0);
    return byName != 0 ? byName : a.$1.compareTo(b.$1);
  });
  return [for (final e in indexed) e.$2];
}
