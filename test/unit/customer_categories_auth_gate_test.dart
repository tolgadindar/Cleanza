import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  group('categories catalog auth gate', () {
    test('categoriesProvider waits for authenticated user', () {
      final source = File(
        'lib/features/auth/controller/firestore_provider.dart',
      ).readAsStringSync();
      final block = source
          .split('final categoriesProvider')[1]
          .split('final serviceTypesProvider')[0];
      expect(block, contains('currentUserProvider'));
      expect(block, contains('authUser == null'));
      expect(block, contains('getDefaultCategories()'));
      expect(block, contains('getAllCategories()'));
    });

    test('serviceTypes rule allows signed-in read', () {
      final rules = File('firestore.rules').readAsStringSync();
      expect(rules, contains('match /serviceTypes/{typeId}'));
      expect(rules, contains('allow read: if isSignedIn()'));
    });
  });
}
