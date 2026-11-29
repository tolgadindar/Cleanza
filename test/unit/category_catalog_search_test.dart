import 'package:cleanza/core/search/category_catalog_search.dart';
import 'package:flutter_test/flutter_test.dart';

CategoryCatalogEntry entry(String name, List<String> subtitles) =>
    CategoryCatalogEntry(
      category: {'name': name},
      name: name,
      subtitles: subtitles,
    );

void main() {
  final entries = [
    entry('Elektrik', ['Priz / Anahtar', 'Sigorta / Kaçak Akım', 'Aydınlatma']),
    entry('Su Tesisatı', ['Su Kaçağı', 'Tıkanıklık', 'Kombi / Petek']),
    entry('Kombi ve Klima', ['Kombi Bakımı', 'Klima Montajı']),
    entry('Temizlik', ['Ev Temizliği', 'Koltuk / Yatak Temizliği']),
  ];

  test('empty query returns every category in order', () {
    final hits = searchCategoryCatalog(entries, '   ');
    expect(hits.map((h) => h.entry.name), [
      'Elektrik',
      'Su Tesisatı',
      'Kombi ve Klima',
      'Temizlik',
    ]);
    expect(hits.every((h) => h.matchedSubtitles.isEmpty), isTrue);
  });

  test('finds a category through its sub-title', () {
    final hits = searchCategoryCatalog(entries, 'priz');
    expect(hits.length, 1);
    expect(hits.single.entry.name, 'Elektrik');
    expect(hits.single.matchedSubtitles, ['Priz / Anahtar']);
    expect(hits.single.nameMatches, isFalse);
  });

  test('is Turkish-aware: İ/ı/ş/ğ/ü/ö/ç fold to ascii', () {
    expect(searchCategoryCatalog(entries, 'TIKANIKLIK').length, 1);
    expect(searchCategoryCatalog(entries, 'kacak').single.entry.name, 'Elektrik');
    expect(searchCategoryCatalog(entries, 'KAÇAĞ').single.entry.name, 'Su Tesisatı');
    expect(searchCategoryCatalog(entries, 'AYDINLATMA').single.entry.name, 'Elektrik');
    expect(foldCategorySearchText('KOMBİ'), 'kombi');
    expect(foldCategorySearchText('Kombı'), 'kombi');
  });

  test('every word must match; name matches rank before sub-title matches', () {
    expect(searchCategoryCatalog(entries, 'klima montaj').single.entry.name,
        'Kombi ve Klima');
    final hits = searchCategoryCatalog(entries, 'kombi');
    expect(hits.map((h) => h.entry.name), ['Kombi ve Klima', 'Su Tesisatı']);
    expect(hits.first.nameMatches, isTrue);
    expect(hits.last.matchedSubtitles, ['Kombi / Petek']);
  });

  test('no match returns an empty list', () {
    expect(searchCategoryCatalog(entries, 'uzay gemisi'), isEmpty);
  });
}
