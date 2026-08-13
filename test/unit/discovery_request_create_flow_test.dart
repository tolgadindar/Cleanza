import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/category_marketplace_rules.dart';
import 'package:cleanza/core/marketplace/customer_job_flow_context.dart';
import 'package:cleanza/core/marketplace/request_type.dart';
import 'package:cleanza/core/marketplace/service_coverage_service.dart';
import 'package:cleanza/features/job_create/job_intake_config.dart';
import 'package:cleanza/features/job_create/job_intake_state.dart';

void main() {
  group('discovery create flow contracts', () {
    test('Boya / Badana label normalizes to discovery category', () {
      expect(
        CategoryMarketplaceRules.requiresDiscoveryForJob(
          categoryId: 'boya_badana',
          categoryName: 'Boya / Badana',
          serviceName: 'Dekoratif Boya',
        ),
        isTrue,
      );
    });

    test('dekoratif boya with large area resolves discovery via flow decision', () {
      final config = JobIntakeConfig.all.firstWhere((c) => c.id == 'painting');
      final state = JobIntakeState(categoryConfig: config)
        ..selectedServiceType = 'Dekoratif Boya'
        ..answers['paint_area_sqm'] = 90
        ..answers['remote_quote_ok'] = 'no';

      final decision = CustomerJobFlowContext.resolveFromIntake(state);
      expect(decision.requiresDiscovery, isTrue);
      expect(
        decision.requestType,
        anyOf(RequestType.onsiteDiscovery, RequestType.remotePreDiscovery),
      );
    });

    test('ServiceAvailabilityReasonCode includes marketClosed', () {
      expect(
        ServiceAvailabilityReasonCode.marketClosed.name,
        'marketClosed',
      );
    });
  });
}
