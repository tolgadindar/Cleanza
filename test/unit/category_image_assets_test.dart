import 'package:cleanza/core/presentation/category_image_assets.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('CategoryImageAssets', () {
    test('resolves canonical and legacy category ids', () {
      expect(
        CategoryImageAssets.resolve({'id': 'su_tesisati'}),
        'assets/images/category-su-tesisati.jpg',
      );
      expect(
        CategoryImageAssets.resolve({'id': 'white_goods'}),
        'assets/images/category-beyaz-esya.jpg',
      );
      expect(
        CategoryImageAssets.resolve({'id': 'door_window'}),
        'assets/images/category-cilingir-kapi-pencere.jpg',
      );
    });

    test('falls back to normalized Turkish display names', () {
      expect(
        CategoryImageAssets.resolve({'name': 'Çilingir, Kapı ve Pencere'}),
        'assets/images/category-cilingir-kapi-pencere.jpg',
      );
      expect(
        CategoryImageAssets.resolve({'name': 'Su Arıtma'}),
        'assets/images/category-su-aritma.jpg',
      );
    });

    test('returns null for an unknown presentation category', () {
      expect(CategoryImageAssets.resolve({'id': 'bilinmeyen'}), isNull);
    });
  });
}
