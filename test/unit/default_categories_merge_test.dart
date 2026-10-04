import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/services/firestore_service.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('varsayılan kategoriler', () {
    test('giriş yapmamış ziyaretçi 15 kategori görür (tek kaynak)', () {
      final defaults = getDefaultCategories();
      expect(defaults.length, 15);
      final ids = defaults.map((c) => c['id']).toSet();
      expect(ids, containsAll(['cilingir', 'su_aritma', 'demir_dograma']));
      expect(ids.length, 15, reason: 'id tekrarı olmamalı');
    });

    test('Firestore\'da 12 kategori varsa eksik 3 çekirdek kategori eklenir', () {
      final twelve = getDefaultCategories()
          .where(
            (c) => !FirestoreService.requiredCategoryIds.contains(c['id']),
          )
          .toList();
      expect(twelve.length, 12);
      final merged = FirestoreService.mergeRequiredCategories(twelve);
      expect(merged.length, 15);
      final ids = merged.map((c) => c['id']).toSet();
      expect(ids, containsAll(FirestoreService.requiredCategoryIds));
    });

    test('kategori zaten varsa (id ya da ad) tekrar eklenmez', () {
      final byId = [
        {'id': 'cilingir', 'name': 'Anahtarcı'},
      ];
      expect(FirestoreService.mergeRequiredCategories(byId).length, 3);
      final byName = [
        {'id': 'xyz', 'name': 'Çilingir'},
      ];
      final merged = FirestoreService.mergeRequiredCategories(byName);
      expect(merged.where((c) => c['name'] == 'Çilingir').length, 1);
    });
  });
}
