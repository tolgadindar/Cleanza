import 'package:cleanza/core/marketplace/canonical_work_package_order.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/core/orchestration/current_action_resolver.dart';
import 'package:cleanza/core/orchestration/current_action_result.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:flutter_test/flutter_test.dart';

JobCard _child({
  required String id,
  required String status,
  required int sequenceIndex,
  List<String> dependencyJobIds = const [],
  String? acceptedProviderId,
  bool visible = false,
}) {
  return JobCard(
    id: id,
    customerId: 'customer_1',
    title: 'Paket $sequenceIndex',
    description: 'Phase 06 child',
    category: 'Tadilat',
    location: 'Alsancak, Konak, İzmir',
    createdAt: DateTime(2026, 1, 1),
    firestoreStatus: status,
    isTestData: true,
    testRunId: 'run_phase06',
    requiresDiscovery: false,
    discoveryRequired: false,
    parentDiscoveryJobId: 'parent_discovery',
    isProjectChild: true,
    sequenceIndex: sequenceIndex,
    phaseIndex: sequenceIndex,
    dependencyJobIds: dependencyJobIds,
    acceptedProviderId: acceptedProviderId,
    providerId: acceptedProviderId,
    visibleToNormalProviders: visible,
  );
}

void main() {
  group('Phase 06 canonical package order', () {
    test('protection precedes demolition when both selected', () {
      final plans = CanonicalWorkPackageOrder.buildPlans([
        'demolition_removal',
        'protection_preparation',
        'debris_transport',
      ]);
      expect(plans.first.tradeId, 'protection_preparation');
      expect(
        plans
            .firstWhere((p) => p.tradeId == 'demolition_removal')
            .dependsOnTradeIds,
        contains('protection_preparation'),
      );
      expect(
        plans
            .firstWhere((p) => p.tradeId == 'debris_transport')
            .dependsOnTradeIds,
        contains('demolition_removal'),
      );
    });

    test('missing protection does not block demolition-only selection', () {
      final plans = CanonicalWorkPackageOrder.buildPlans([
        'demolition_removal',
        'debris_transport',
      ]);
      expect(plans.first.tradeId, 'demolition_removal');
      expect(plans.first.dependsOnTradeIds, isEmpty);
      expect(
        CanonicalWorkPackageOrder.resolveActiveTradeId(
          plans: plans,
          completedTradeIds: {},
        ),
        'demolition_removal',
      );
      expect(
        CanonicalWorkPackageOrder.resolveActiveTradeId(
          plans: plans,
          completedTradeIds: {'demolition_removal'},
        ),
        'debris_transport',
      );
    });

    test('later package stays blocked until dependency complete', () {
      final plans = CanonicalWorkPackageOrder.buildPlans([
        'demolition_removal',
        'debris_transport',
        'post_construction_cleaning',
      ]);
      expect(
        CanonicalWorkPackageOrder.resolveActiveTradeId(
          plans: plans,
          completedTradeIds: {},
        ),
        'demolition_removal',
      );
      expect(
        CanonicalWorkPackageOrder.resolveActiveTradeId(
          plans: plans,
          completedTradeIds: {'demolition_removal'},
        ),
        'debris_transport',
      );
    });

    test('plumbing then tiling get unique sequenceIndex and deps', () {
      final plans = CanonicalWorkPackageOrder.buildPlans([
        'tile_ceramic',
        'plumbing_infrastructure',
      ]);
      expect(plans.length, 2);
      expect(plans[0].tradeId, 'plumbing_infrastructure');
      expect(plans[0].sequenceIndex, 0);
      expect(plans[0].dependsOnTradeIds, isEmpty);
      expect(plans[1].tradeId, 'tile_ceramic');
      expect(plans[1].sequenceIndex, 1);
      expect(plans[1].dependsOnTradeIds, contains('plumbing_infrastructure'));
      expect(plans.map((p) => p.sequenceIndex).toSet().length, 2);
    });

    test('regeneration preserves deterministic order', () {
      final a = CanonicalWorkPackageOrder.buildPlans([
        'plumbing_infrastructure',
        'tile_ceramic',
      ]);
      final b = CanonicalWorkPackageOrder.buildPlans([
        'tile_ceramic',
        'plumbing_infrastructure',
      ]);
      expect(
        a.map((p) => [p.tradeId, p.sequenceIndex, p.dependsOnTradeIds]),
        b.map((p) => [p.tradeId, p.sequenceIndex, p.dependsOnTradeIds]),
      );
    });
  });

  group('Phase 06 provider field on child packages', () {
    test('payment_received child can transition to on_the_way', () {
      expect(
        JobStatusMapper.canTransition(
          JobStatusValue.paymentReceived,
          JobStatusValue.providerOnTheWay,
        ),
        isTrue,
      );
      expect(
        JobStatusMapper.providerActionTargetStatus(
          JobStatusValue.paymentReceived,
        ),
        JobStatusValue.providerOnTheWay,
      );
    });

    test('resolver shows Yola Çık for paid assigned child', () {
      final child = _child(
        id: 'child_1',
        status: JobStatusValue.paymentReceived,
        sequenceIndex: 0,
        acceptedProviderId: 'p1',
        visible: true,
      );
      final result = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:provider',
          workspace: 'provider',
          authenticatedUid: 'p1',
          assignmentActive: true,
          job: child,
        ),
      );
      expect(result.currentPrimaryActionKey, CurrentActionKeys.travelToJob);
      expect(result.labelTr, 'Yola Çık');
    });
  });
}
