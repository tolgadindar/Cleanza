import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/catalog/canonical_category_registry.dart';
import 'package:cleanza/core/catalog/discovery_level.dart';
import 'package:cleanza/core/catalog/schema_key_registry.dart';
import 'package:cleanza/core/discovery/discovery_form_schemas.dart';
import 'package:cleanza/core/marketplace/category_id_registry.dart';
import 'package:cleanza/core/services/intake_form_schemas.dart';

void main() {
  group('CanonicalCategoryRegistry', () {
    test('has exactly 12 domains', () {
      expect(CanonicalCategoryRegistry.categoryCount, 12);
      expect(CanonicalCategoryRegistry.hasUniqueCategoryIds(), isTrue);
    });

    test('registers master-spec subcategory coverage (>=105)', () {
      expect(
        CanonicalCategoryRegistry.subcategoryCount,
        greaterThanOrEqualTo(105),
      );
      expect(CanonicalCategoryRegistry.hasUniqueSubcategoryIds(), isTrue);
    });

    test('resolves home and legacy aliases', () {
      expect(
        CanonicalCategoryRegistry.resolveCategoryId('tesisat'),
        'su_tesisati',
      );
      expect(
        CanonicalCategoryRegistry.resolveCategoryId('boya'),
        'boya_badana',
      );
      expect(
        CanonicalCategoryRegistry.resolveCategoryId('door_window'),
        'kapi_pencere',
      );
      expect(
        CanonicalCategoryRegistry.resolveCategoryId('ilaclama'),
        'pest_control',
      );
    });

    test('CategoryIdRegistry aligns with canonical plumbing/painting', () {
      expect(CategoryIdRegistry.canonicalKey('plumbing'), 'su_tesisati');
      expect(CategoryIdRegistry.canonicalKey('tesisat'), 'su_tesisati');
      expect(CategoryIdRegistry.canonicalKey('boya'), 'boya_badana');
      expect(CategoryIdRegistry.canonicalKey('door_window'), 'kapi_pencere');
    });

    test(
      'pest requires credentials; official periodic is K3 and separated',
      () {
        final pest = CanonicalCategoryRegistry.subcategoryById('cockroach_ant');
        expect(pest, isNotNull);
        expect(pest!.credentialRequirements, isNotEmpty);
        expect(pest.defaultDiscoveryLevel, DiscoveryLevel.k1);

        final official = CanonicalCategoryRegistry.subcategoryById(
          'official_periodic_control',
        );
        expect(official, isNotNull);
        expect(official!.officialPeriodicControl, isTrue);
        expect(official.preventiveMaintenance, isFalse);
        expect(official.defaultDiscoveryLevel, DiscoveryLevel.k3);

        final preventive = CanonicalCategoryRegistry.subcategoryById(
          'home_maintenance_checkup',
        );
        expect(preventive!.preventiveMaintenance, isTrue);
        expect(preventive.officialPeriodicControl, isFalse);
      },
    );

    test('intake and discovery schema refs exist in live schema maps', () {
      for (final id in CatalogSchemaKeyRegistry.knownIntakeSchemaIds) {
        expect(IntakeFormSchemas.byId(id), isNotNull, reason: id);
      }
      for (final id in CatalogSchemaKeyRegistry.knownDiscoverySchemaIds) {
        expect(DiscoveryFormSchemas.byId(id), isNotNull, reason: id);
      }
    });

    test('category toJson is deterministic', () {
      final json = CanonicalCategoryRegistry.all.first.toJson();
      expect(json['id'], 'temizlik');
      expect(json['subcategoryCount'], greaterThan(0));
    });
  });
}
