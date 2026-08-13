import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/services/service_catalog.dart';
import 'package:cleanza/core/marketplace/category_id_registry.dart';
import 'package:cleanza/features/job_create/job_intake_config.dart';

void main() {
  group(
    'Eksik kategoriler (regression: müşteri çilingir/su arıtma/demir '
    'doğrama için platformda kategori bulamıyordu)',
    () {
      test('ServiceCatalog çilingir, su_aritma, demir_dograma içerir', () {
        expect(ServiceCatalog.byServiceId('cilingir'), isNotNull);
        expect(ServiceCatalog.byServiceId('su_aritma'), isNotNull);
        expect(ServiceCatalog.byServiceId('demir_dograma'), isNotNull);
      });

      test('Türkçe arama terimleri katalogda doğru servise çözümlenir', () {
        expect(
          ServiceCatalog.resolve(serviceName: 'Çilingir')?.serviceId,
          'cilingir',
        );
        expect(
          ServiceCatalog.resolve(serviceName: 'kilit değişimi')?.serviceId,
          'cilingir',
        );
        expect(
          ServiceCatalog.resolve(serviceName: 'Su Arıtma')?.serviceId,
          'su_aritma',
        );
        expect(
          ServiceCatalog.resolve(serviceName: 'Demir Doğrama')?.serviceId,
          'demir_dograma',
        );
        expect(
          ServiceCatalog.resolve(serviceName: 'korkuluk')?.serviceId,
          'demir_dograma',
        );
      });

      test('CategoryIdRegistry Türkçe karakterli adları doğru normalize eder', () {
        expect(CategoryIdRegistry.canonicalKey('Çilingir'), 'cilingir');
        expect(CategoryIdRegistry.canonicalKey('Su Arıtma'), 'su_aritma');
        expect(CategoryIdRegistry.canonicalKey('Demir Doğrama'), 'demir_dograma');
      });

      test('JobIntakeConfig her üç kategori için özel bir sihirbaz sağlar '
          '(genel fallback yerine)', () {
        final cilingir = JobIntakeConfig.resolveCategory('Çilingir');
        expect(cilingir.id, 'cilingir');
        expect(cilingir.questions, isNotEmpty);

        final suAritma = JobIntakeConfig.resolveCategory('Su Arıtma');
        expect(suAritma.id, 'su_aritma');
        expect(suAritma.questions, isNotEmpty);

        final demirDograma = JobIntakeConfig.resolveCategory('Demir Doğrama');
        expect(demirDograma.id, 'demir_dograma');
        expect(demirDograma.questions, isNotEmpty);
      });

      test('mainCategoryLabels üç yeni kategoriyi de listeler', () {
        expect(JobIntakeConfig.mainCategoryLabels, contains('Çilingir'));
        expect(JobIntakeConfig.mainCategoryLabels, contains('Su Arıtma'));
        expect(JobIntakeConfig.mainCategoryLabels, contains('Demir Doğrama'));
      });
    },
  );
}
