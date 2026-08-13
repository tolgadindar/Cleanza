import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/search/customer_home_search.dart';

// Provider matching moved server-side (searchMarketplaceProviders) in
// "Phase 20: complete UX and product integrity hardening" — this filter is
// category-only now; see the class doc comment in customer_home_search.dart.
void main() {
  group('CustomerHomeSearchFilter', () {
    test('filters categories with Turkish normalization', () {
      final filter = CustomerHomeSearchFilter('temiz');
      final categories = [
        {'name': 'Temizlik'},
        {'name': 'Elektrik'},
      ];

      final result = filter.filterCategories(categories);
      expect(result.length, 1);
      expect(result.first['name'], 'Temizlik');
    });
  });
}
