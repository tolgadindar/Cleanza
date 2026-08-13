import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/catalog/canonical_category_registry.dart';
import 'package:cleanza/core/marketplace/category_id_registry.dart';
import 'package:cleanza/features/job_create/job_intake_config.dart';
import 'package:cleanza/features/job_create/job_intake_registry.dart';
import 'package:cleanza/features/job_create/job_intake_state.dart';
import 'package:cleanza/core/trust/trust_validation.dart';
import 'package:cleanza/services/price_research_service.dart';

void main() {
  group('Price research system', () {
    test('all canonical categories are eligible', () {
      expect(CanonicalCategoryRegistry.categoryCount, 12);
      for (final category in CanonicalCategoryRegistry.all) {
        final config = JobIntakeConfig.resolveCategory(category.displayNameTr);
        expect(config.id, isNot('generic'));
        expect(JobIntakeRegistry.supportsPriceResearch(config), isTrue);
      }
    });

    test(
      'pest control price research payload validates without full address',
      () {
        final config = JobIntakeConfig.resolveCategory('İlaçlama / Haşere');
        final state = JobIntakeState(categoryConfig: config);
        state.selectedServiceType = 'Güve';
        state.answers['property_type'] = 'home_apartment';
        state.answers['service_goal'] = 'price_research';
        state.onAnswerChanged('service_goal', 'price_research');
        state.city = 'İzmir';
        state.district = 'Konak';
        state.neighborhood = 'Akıncı';
        state.description =
            'Mutfak ve salonda güve görüyorum, fiyat araştırması yapıyorum.';
        state.urgency = 'price_research_only';

      expect(state.isPriceResearchOnly, isTrue);
      expect(
        TrustValidation.validatePriceResearchPayload(
          category: state.categoryConfig.label,
          serviceType: state.selectedServiceType,
          city: state.city,
          district: state.district,
          neighborhood: state.neighborhood,
          description: state.description,
        ),
        isNull,
      );
        final payload = state.buildAnswersPayload();
        expect(payload['service_goal'], 'price_research');
        expect(payload['pest_type'], 'Güve');
      },
    );

    test('price research service uses us-central1 region', () {
      expect(PriceResearchService.region, 'us-central1');
    });

    test('slash category labels resolve canonical ids', () {
      expect(
        CategoryIdRegistry.canonicalKey('İlaçlama / Haşere'),
        'pest_control',
      );
      expect(CategoryIdRegistry.canonicalKey('Boya/Badana'), 'boya_badana');
    });
  });
}
