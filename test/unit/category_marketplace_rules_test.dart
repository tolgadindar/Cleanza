import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/category_marketplace_rules.dart';

void main() {
  group('CategoryMarketplaceRules discovery routing', () {
    test('Tadilat label requires discovery', () {
      expect(CategoryMarketplaceRules.requiresDiscoveryForCategoryName('Tadilat'), isTrue);
      expect(CategoryMarketplaceRules.requiresDiscoveryForCategoryName('TADİLAT'), isTrue);
    });

    test('renovation category id requires discovery', () {
      expect(
        CategoryMarketplaceRules.requiresDiscoveryForJob(
          categoryId: 'renovation',
          categoryName: 'Tadilat',
        ),
        isTrue,
      );
    });

    test('Komple Tadilat service requires discovery', () {
      expect(
        CategoryMarketplaceRules.requiresDiscoveryForJob(
          categoryId: 'renovation',
          categoryName: 'Tadilat',
          serviceName: 'Komple Tadilat',
        ),
        isTrue,
      );
    });

    test('Elektrik normal service does not require discovery', () {
      expect(
        CategoryMarketplaceRules.requiresDiscoveryForJob(
          categoryId: 'electric',
          categoryName: 'Elektrik',
          serviceName: 'Priz Arızası',
        ),
        isFalse,
      );
    });

    test('Boya / Badana slash label requires discovery', () {
      expect(
        CategoryMarketplaceRules.requiresDiscoveryForJob(
          categoryId: 'boya_badana',
          categoryName: 'Boya / Badana',
          serviceName: 'Dekoratif Boya',
        ),
        isTrue,
      );
    });
  });
}
