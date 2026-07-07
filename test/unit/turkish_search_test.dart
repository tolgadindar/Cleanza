import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/search/turkish_search.dart';

void main() {
  group('TurkishSearch', () {
    test('matches Turkish characters case-insensitively', () {
      expect(TurkishSearch.matches('kon', 'Konak'), isTrue);
      expect(TurkishSearch.matches('guz', 'Güzelyalı'), isTrue);
      expect(TurkishSearch.matches('elek', 'Elektrik'), isTrue);
      expect(TurkishSearch.matches('ISTANBUL', 'İstanbul'), isTrue);
    });

    test('filterAndRank prioritizes prefix matches', () {
      final ranked = TurkishSearch.filterAndRank(
        items: ['Konak', 'Ankara', 'Konaklı'],
        query: 'kon',
      );

      expect(ranked.first, 'Konak');
      expect(ranked, contains('Konaklı'));
      expect(ranked, isNot(contains('Ankara')));
    });
  });
}
