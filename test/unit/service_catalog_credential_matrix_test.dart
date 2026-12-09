import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/services/service_catalog.dart';

/// Covers the category→credential matrix (usta belge sistemi, operatör
/// onayı 2026-08-03, Faz 0). See ServiceTypeConfig.requiredProviderDocuments
/// doc comment for the three-state semantics being tested here.
void main() {
  ServiceTypeConfig byId(String id) =>
      ServiceCatalog.all.firstWhere((s) => s.serviceId == id);

  group('regulatedWorkIndicators invariant', () {
    test(
      'every config with regulatedWorkIndicators also declares requiredProviderDocuments '
      '(an indicator without a document requirement is meaningless)',
      () {
        for (final s in ServiceCatalog.all) {
          if (s.regulatedWorkIndicators.isNotEmpty) {
            expect(
              s.requiredProviderDocuments,
              isNotEmpty,
              reason: s.serviceId,
            );
          }
        }
      },
    );
  });

  group('normal categories require no extra credential', () {
    for (final id in [
      'temizlik',
      'montaj',
      'beyaz_esya',
      'kucuk_tamir',
      'peyzaj',
    ]) {
      test('$id has no requiredProviderDocuments', () {
        expect(byId(id).requiredProviderDocuments, isEmpty);
      });
    }
  });

  test("montaj resolves 'Kapı / Pencere' via alias (no separate serviceId)", () {
    final config = ServiceCatalog.resolve(serviceName: 'Kapı / Pencere');
    expect(config, isNotNull);
    expect(config!.serviceId, 'montaj');
    expect(config.requiredProviderDocuments, isEmpty);
  });

  group('conditionally-regulated categories (basic work is free)', () {
    test('elektrik: basic work free, panel/topraklama/tesisat yenileme gated', () {
      final s = byId('elektrik');
      expect(s.requiredProviderDocuments, isNotEmpty);
      expect(s.regulatedWorkIndicators, isNotEmpty);
      expect(s.regulatedWorkIndicators, contains('panel_yenileme'));
      expect(s.regulatedWorkIndicators, contains('topraklama'));
    });

    test('su_tesisati: basic work free, komple/banyo/tesisat yenileme gated', () {
      final s = byId('su_tesisati');
      expect(s.requiredProviderDocuments, isNotEmpty);
      expect(s.regulatedWorkIndicators, contains('komple_tesisat'));
      expect(s.regulatedWorkIndicators, contains('tesisat_yenileme'));
    });

    test('boya_badana: interior free, dış cephe/yükseklik gated', () {
      final s = byId('boya_badana');
      expect(s.requiredProviderDocuments, isNotEmpty);
      expect(s.regulatedWorkIndicators, contains('dis_cephe'));
      expect(s.regulatedWorkIndicators, contains('yukseklik'));
    });


    test(
      'periodic_maintenance: normal visits free, resmî rapor paketleri gated',
      () {
        final s = byId('periodic_maintenance');
        expect(s.requiredProviderDocuments, isNotEmpty);
        expect(s.regulatedWorkIndicators, contains('resmi_kontrol'));
      },
    );
  });

  group('klima branches into Klima / Kombi-Doğalgaz subcategories', () {
    test('top-level flat fields are empty (subcategory model applies)', () {
      final s = byId('klima');
      expect(s.requiredProviderDocuments, isEmpty);
      expect(s.regulatedWorkIndicators, isEmpty);
      expect(s.regulatedSubcategories, hasLength(3));
    });

    test("'Klima' subcategory needs no document", () {
      final s = byId('klima');
      final klima = s.regulatedSubcategories.firstWhere((x) => x.id == 'klima');
      expect(klima.requiredProviderDocuments, isEmpty);
    });

    test("'Kombi / Doğalgaz' subcategory requires a document and gas indicators", () {
      final s = byId('klima');
      final kombi = s.regulatedSubcategories.firstWhere(
        (x) => x.id == 'kombi_dogalgaz',
      );
      expect(kombi.requiredProviderDocuments, isNotEmpty);
      expect(kombi.regulatedWorkIndicators, contains('dogalgaz'));
      expect(kombi.regulatedWorkIndicators, contains('kombi'));
    });

    test("'Klima Satış + Montaj (F-gaz)' requires the F-gaz document and only "
        'the product-order indicator (normal klima work stays document-free)', () {
      final s = byId('klima');
      final fgaz = s.regulatedSubcategories.firstWhere((x) => x.id == 'klima_fgaz');
      expect(fgaz.requiredProviderDocuments, ['fgaz_mesleki_yeterlilik_belgesi']);
      expect(fgaz.regulatedWorkIndicators, ['klima_fgaz_montaj']);
    });
  });

  group('always-regulated categories (whole category gated)', () {
    test(
      'pest_control requires documents with no conditional indicators '
      '(the whole category is regulated, unlike elektrik/su_tesisati)',
      () {
        final s = byId('pest_control');
        expect(s.requiredProviderDocuments, isNotEmpty);
        expect(s.regulatedWorkIndicators, isEmpty);
      },
    );
  });
}
