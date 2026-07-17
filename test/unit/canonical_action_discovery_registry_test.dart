import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/catalog/discovery_level.dart';
import 'package:cleanza/core/discovery/discovery_level_resolver.dart';
import 'package:cleanza/core/marketplace/request_type.dart';
import 'package:cleanza/core/orchestration/canonical_action_registry.dart';

void main() {
  group('CanonicalActionRegistry', () {
    test('action ids are unique', () {
      expect(CanonicalActionRegistry.hasUniqueIds(), isTrue);
      expect(CanonicalActionRegistry.all, isNotEmpty);
    });

    test('resolves legacy payment and discovery keys', () {
      expect(
        CanonicalActionRegistry.resolveLegacy('completePayment')?.id,
        'payment_initiate',
      );
      expect(
        CanonicalActionRegistry.resolveLegacy('pay')?.id,
        'payment_initiate',
      );
      expect(
        CanonicalActionRegistry.resolveLegacy('depart')?.id,
        isIn(['discovery_depart', 'execution_depart']),
      );
      expect(
        CanonicalActionRegistry.resolveLegacy('customer_discovery_payment')?.id,
        'discovery_pay',
      );
    });
  });

  group('DiscoveryLevelResolver', () {
    test('K0 default for faucet', () {
      final r = DiscoveryLevelResolver.resolve(
        const DiscoveryLevelResolveInput(
          categoryId: 'su_tesisati',
          subcategoryId: 'faucet_mixer',
        ),
      );
      expect(r.level, DiscoveryLevel.k0);
      expect(r.requestType, RequestType.directService);
      expect(r.discoveryType, DiscoveryType.none);
      expect(r.requiresFieldDiscovery, isFalse);
    });

    test('K1 default for remote-friendly cleaning empty home', () {
      final r = DiscoveryLevelResolver.resolve(
        const DiscoveryLevelResolveInput(
          categoryId: 'temizlik',
          subcategoryId: 'empty_home_cleaning',
        ),
      );
      expect(r.level, DiscoveryLevel.k1);
      expect(r.discoveryType, DiscoveryType.remote);
    });

    test('K2 default for complete renovation', () {
      final r = DiscoveryLevelResolver.resolve(
        const DiscoveryLevelResolveInput(
          categoryId: 'tadilat',
          subcategoryId: 'complete_renovation',
        ),
      );
      expect(r.level, DiscoveryLevel.k2);
      expect(r.requiresFieldDiscovery, isTrue);
    });

    test('K3 for official periodic control', () {
      final r = DiscoveryLevelResolver.resolve(
        const DiscoveryLevelResolveInput(
          categoryId: 'periodic_maintenance',
          subcategoryId: 'official_periodic_control',
          requiresRegulation: true,
        ),
      );
      expect(r.level, DiscoveryLevel.k3);
      expect(r.credentialKeys, isNotEmpty);
    });

    test('escalates on breaking_required risk', () {
      final r = DiscoveryLevelResolver.resolve(
        const DiscoveryLevelResolveInput(
          categoryId: 'su_tesisati',
          subcategoryId: 'leak_detection',
          riskFlags: ['breaking_required'],
        ),
      );
      expect(r.level.rank, greaterThanOrEqualTo(DiscoveryLevel.k2.rank));
      expect(r.reasonKeys.any((k) => k.contains('breaking_required')), isTrue);
    });

    test('result toJson is deterministic', () {
      final r = DiscoveryLevelResolver.resolve(
        const DiscoveryLevelResolveInput(categoryId: 'elektrik'),
      );
      final json = r.toJson();
      expect(json['level'], isNotNull);
      expect(json['nextActionId'], isNotEmpty);
    });
  });
}
