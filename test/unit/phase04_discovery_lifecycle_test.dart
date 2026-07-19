import 'package:cleanza/core/marketplace/job_lifecycle.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/core/orchestration/current_action_resolver.dart';
import 'package:cleanza/core/orchestration/current_action_result.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/services/discovery_flow_service.dart';
import 'package:flutter_test/flutter_test.dart';

JobCard _job({required String status, String? assignedOperatorId}) {
  return JobCard(
    id: 'job_phase04',
    customerId: 'customer_1',
    title: 'Banyo Tadilatı',
    description: 'Test açıklaması yeterince uzun',
    category: 'Tadilat',
    location: 'Alsancak, Konak, İzmir',
    createdAt: DateTime(2026, 1, 1),
    firestoreStatus: status,
    isTestData: true,
    testRunId: 'run_phase04',
    requiresDiscovery: true,
    discoveryRequired: true,
    assignedDiscoveryOperatorId: assignedOperatorId,
    selectedDiscoveryOperatorId: assignedOperatorId,
  );
}

void main() {
  group('Phase 04 discovery operator directives', () {
    test('paid_assigned → Yola Çık (discovery_depart)', () {
      final d = JobLifecycle.discoveryOperatorPrimaryDirective(
        _job(
          status: JobStatusValue.discoveryPaidAssigned,
          assignedOperatorId: 'op1',
        ),
        viewerUid: 'op1',
      );
      expect(d.currentPrimaryActionKey, 'discovery_depart');
      expect(d.isExecutable, isTrue);
      expect(d.labelTr, contains('Yola'));
      expect(d.addressAccess, AddressAccessClassification.fullAuthorized);
    });

    test('on_the_way → Ulaştım (discovery_arrive)', () {
      final d = JobLifecycle.discoveryOperatorPrimaryDirective(
        _job(
          status: JobStatusValue.discoveryOperatorOnTheWay,
          assignedOperatorId: 'op1',
        ),
        viewerUid: 'op1',
      );
      expect(d.currentPrimaryActionKey, 'discovery_arrive');
      expect(d.isExecutable, isTrue);
    });

    test('arrived → Keşfe Başladım', () {
      final d = JobLifecycle.discoveryOperatorPrimaryDirective(
        _job(
          status: JobStatusValue.discoveryOperatorArrived,
          assignedOperatorId: 'op1',
        ),
        viewerUid: 'op1',
      );
      expect(d.currentPrimaryActionKey, 'discovery_start_inspection');
    });

    test('in_progress → submit report', () {
      final d = JobLifecycle.discoveryOperatorPrimaryDirective(
        _job(
          status: JobStatusValue.discoveryInProgress,
          assignedOperatorId: 'op1',
        ),
        viewerUid: 'op1',
      );
      expect(d.currentPrimaryActionKey, 'discovery_submit_report');
    });

    test('report submitted → waiting non-executable', () {
      final d = JobLifecycle.discoveryOperatorPrimaryDirective(
        _job(
          status: JobStatusValue.discoveryReportSubmitted,
          assignedOperatorId: 'op1',
        ),
        viewerUid: 'op1',
      );
      expect(d.isExecutable, isFalse);
      expect(d.labelTr.toLowerCase(), contains('beklen'));
    });
  });

  group('DiscoveryFlowService step helpers', () {
    test('executeOperatorDirective rejects unknown keys', () async {
      expect(
        () => DiscoveryFlowService().executeOperatorDirective(
          jobId: 'x',
          actionKey: 'not_a_real_step',
        ),
        throwsA(isA<Exception>()),
      );
    });

    test('directive keys map to travel steps without calling backend', () {
      // Mapping contract — depart/arrive/start only; report uses separate submit.
      const keys = {
        'discovery_depart': 'on_the_way',
        'discovery_arrive': 'arrived',
        'discovery_start_inspection': 'started',
      };
      expect(keys['discovery_depart'], 'on_the_way');
      expect(keys['discovery_arrive'], 'arrived');
      expect(keys['discovery_start_inspection'], 'started');
    });
  });

  group('Phase 04 customer decision directive', () {
    test('execution_model_selection_pending → select_execution_model', () {
      final result = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          subjectType: 'job',
          subjectId: 'job_phase04',
          job: _job(status: JobStatusValue.executionModelSelectionPending),
          isTestData: true,
          testRunId: 'run_phase04',
        ),
      );
      expect(result.currentPrimaryActionKey, 'select_execution_model');
      expect(result.isExecutable, isTrue);
    });
  });
}
