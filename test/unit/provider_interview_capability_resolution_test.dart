import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/services/service_catalog.dart';

/// Covers the display-name -> ServiceTypeConfig resolution that
/// provider_interview_screen.dart's _submitRegulatedCapabilityRequests()
/// relies on (usta belge sistemi, operatör onayı 2026-08-03). The
/// interview screen's category picker uses Turkish display strings
/// ('Kombi ve Klima'), not catalog serviceIds ('klima') — this test
/// guards against a silent resolution failure that would make the
/// admin-approval gate never trigger for a real category.
void main() {
  // Mirrors provider_interview_screen.dart's _categories list.
  const categories = [
    'Temizlik',
    'Su Tesisatı',
    'Elektrik',
    'Boya/Badana',
    'Montaj',
    'Tadilat',
    'Beyaz Eşya',
    'Kombi ve Klima',
    'Peyzaj',
    'Kapı / Pencere',
    'İlaçlama',
    'Periyodik Bakım',
  ];

  // Categories that should resolve AND require a regulated document,
  // per the matrix populated in service_catalog.dart.
  const expectedRegulated = {
    'Su Tesisatı': 'su_tesisati',
    'Elektrik': 'elektrik',
    'Boya/Badana': 'boya_badana',
    'İlaçlama': 'pest_control',
  };

  // Peyzaj (own serviceId) and Kapı / Pencere (montaj alias) were added to
  // the catalog on 2026-08-03 to close a resolution gap — both must now
  // resolve. Kept as an explicit resolvability check (not "unresolvable")
  // since a regression here would silently drop the category everywhere
  // ServiceCatalog.resolve is used, not just in this screen.
  const expectedResolvable = {'Peyzaj': 'peyzaj', 'Kapı / Pencere': 'montaj'};

  test('every interview category display name resolves to a catalog entry', () {
    for (final name in categories) {
      final config = ServiceCatalog.resolve(serviceName: name);
      expect(config, isNotNull, reason: '$name should resolve to a catalog entry');
    }
  });

  test('regulated categories resolve to the expected serviceId with a real document requirement', () {
    for (final entry in expectedRegulated.entries) {
      final config = ServiceCatalog.resolve(serviceName: entry.key);
      expect(config, isNotNull, reason: entry.key);
      expect(config!.serviceId, entry.value, reason: entry.key);
      expect(
        config.requiredProviderDocuments,
        isNotEmpty,
        reason: '${entry.key} must have a real document requirement for the gate to matter',
      );
    }
  });

  test(
    "'Kombi ve Klima' resolves to 'klima', which branches into subcategories "
    'instead of a flat document requirement',
    () {
      final config = ServiceCatalog.resolve(serviceName: 'Kombi ve Klima');
      expect(config, isNotNull);
      expect(config!.serviceId, 'klima');
      expect(config.requiredProviderDocuments, isEmpty);
      expect(config.regulatedSubcategories, hasLength(3));
      expect(
        config.regulatedSubcategories
            .firstWhere((s) => s.id == 'kombi_dogalgaz')
            .requiredProviderDocuments,
        isNotEmpty,
      );
    },
  );

  test('newly-added normal categories resolve to the expected serviceId with no document', () {
    for (final entry in expectedResolvable.entries) {
      final config = ServiceCatalog.resolve(serviceName: entry.key);
      expect(config, isNotNull, reason: entry.key);
      expect(config!.serviceId, entry.value, reason: entry.key);
      expect(config.requiredProviderDocuments, isEmpty, reason: entry.key);
    }
  });

  test('non-regulated categories resolve but require no document', () {
    for (final name in ['Temizlik', 'Montaj', 'Beyaz Eşya']) {
      final config = ServiceCatalog.resolve(serviceName: name);
      expect(config, isNotNull, reason: name);
      expect(config!.requiredProviderDocuments, isEmpty, reason: name);
    }
  });
}
