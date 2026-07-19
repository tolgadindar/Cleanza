import 'package:cleanza/core/marketplace/canonical_work_package_order.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('CanonicalWorkPackageOrder', () {
    test('demolition precedes debris transport', () {
      expect(
        kHardDependsOn['debris_transport'],
        contains('demolition_removal'),
      );
      expect(
        kCanonicalSortByTrade['demolition_removal']!,
        lessThan(kCanonicalSortByTrade['debris_transport']!),
      );
    });

    test('protection preparation precedes demolition when mapped', () {
      expect(
        kHardDependsOn['demolition_removal'],
        contains('protection_preparation'),
      );
      expect(
        kCanonicalSortByTrade['protection_preparation']!,
        lessThan(kCanonicalSortByTrade['demolition_removal']!),
      );
    });

    test('waterproofing depends on plumbing', () {
      expect(
        kHardDependsOn['waterproofing'],
        contains('plumbing_infrastructure'),
      );
    });

    test('post_construction_cleaning is after installation', () {
      expect(
        kCanonicalSortByTrade['post_construction_cleaning']!,
        greaterThan(kCanonicalSortByTrade['installation_assembly']!),
      );
    });

    test('demolition debris and cleaning remain separate trades', () {
      expect(kCanonicalPhaseByTrade.containsKey('demolition_removal'), isTrue);
      expect(kCanonicalPhaseByTrade.containsKey('debris_transport'), isTrue);
      expect(
        kCanonicalPhaseByTrade.containsKey('post_construction_cleaning'),
        isTrue,
      );
      expect(
        kCanonicalPhaseByTrade['demolition_removal'],
        isNot(kCanonicalPhaseByTrade['debris_transport']),
      );
    });
  });
}
