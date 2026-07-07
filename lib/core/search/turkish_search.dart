class TurkishSearch {
  TurkishSearch._();

  static String normalize(String input) {
    return input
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

  static bool matches(String query, String candidate) {
    if (query.trim().isEmpty) return true;
    return normalize(candidate).contains(normalize(query));
  }

  static int score(String query, String candidate) {
    if (query.trim().isEmpty) return 0;
    final normalizedQuery = normalize(query);
    final normalizedCandidate = normalize(candidate);
    if (normalizedCandidate == normalizedQuery) return 1000;
    if (normalizedCandidate.startsWith(normalizedQuery)) return 500;
    if (normalizedCandidate.contains(normalizedQuery)) return 100;
    return 0;
  }

  static List<String> filterAndRank({
    required List<String> items,
    required String query,
  }) {
    if (query.trim().isEmpty) return items;
    final scored = items
        .map((item) => (item: item, score: score(query, item)))
        .where((entry) => entry.score > 0)
        .toList()
      ..sort((a, b) => b.score.compareTo(a.score));
    return scored.map((entry) => entry.item).toList();
  }
}
