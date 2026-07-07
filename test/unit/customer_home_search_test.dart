import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/search/customer_home_search.dart';
import 'package:cleanza/models/user_model.dart';

void main() {
  group('CustomerHomeSearchFilter', () {
    test('finds providers by public display name without strict userType filter', () {
      final provider = UserModel(
        uid: 'p1',
        email: 'usta@test.com',
        userType: 'customer',
        displayName: '',
        providerStatus: 'approved',
        isProvider: true,
        createdAt: DateTime(2024, 1, 1),
        firstName: 'Ahmet',
        lastName: 'Usta',
        profession: 'Elektrik',
        serviceCategories: const ['Elektrik'],
      );

      final filter = CustomerHomeSearchFilter('elek');
      expect(filter.matchesProvider(provider), isTrue);
    });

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
