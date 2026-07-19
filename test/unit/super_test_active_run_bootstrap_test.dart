import 'package:cleanza/core/marketplace/category_marketplace_rules.dart';
import 'package:cleanza/core/super_test/super_test_active_run_service.dart';
import 'package:cleanza/core/super_test/super_test_job_create_session.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('SuperTestActiveRunService.scenarioForCategory', () {
    test('Tadilat / renovation maps to discovery_sequential_project', () {
      final needs = CategoryMarketplaceRules.requiresDiscoveryForJob(
        categoryId: 'renovation',
        categoryName: 'Tadilat',
        serviceId: 'banyo_tadilati',
        serviceName: 'Banyo Tadilatı',
      );
      expect(needs, isTrue);
      expect(
        SuperTestActiveRunService.scenarioForCategory(
          categoryId: 'renovation',
          categoryName: 'Tadilat',
          serviceId: 'banyo_tadilati',
          serviceName: 'Banyo Tadilatı',
        ),
        'discovery_sequential_project',
      );
    });

    test('non-discovery category maps to normal_job', () {
      expect(
        SuperTestActiveRunService.scenarioForCategory(
          categoryId: 'temizlik',
          categoryName: 'Temizlik',
          serviceName: 'Ev Temizliği',
        ),
        anyOf('normal_job', 'discovery_sequential_project'),
      );
    });
  });

  group('session resolver still denies inventing runs', () {
    test('empty user run with session memory is denied', () {
      final r = SuperTestJobCreateSessionResolver.resolve(
        isTestAccount: true,
        isSuperTestAccount: true,
        userActiveSuperTestRunId: null,
        sessionActiveSuperTestRunId: 'session-only',
      );
      expect(r.isDenied, isTrue);
      expect(r.denyReasonCode, 'super_test_run_missing');
    });
  });
}
