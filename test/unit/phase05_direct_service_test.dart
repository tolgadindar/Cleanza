import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/core/orchestration/current_action_resolver.dart';
import 'package:cleanza/core/orchestration/current_action_result.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:flutter_test/flutter_test.dart';

JobCard _directJob({required String status, String? acceptedProviderId}) {
  return JobCard(
    id: 'job_phase05_direct',
    customerId: 'customer_1',
    title: 'Elektrik Arıza',
    description: 'Priz çalışmıyor, acil müdahale',
    category: 'Elektrik',
    location: 'Alsancak, Konak, İzmir',
    createdAt: DateTime(2026, 1, 1),
    firestoreStatus: status,
    isTestData: true,
    testRunId: 'run_phase05',
    requiresDiscovery: false,
    discoveryRequired: false,
    acceptedProviderId: acceptedProviderId,
    providerId: acceptedProviderId,
  );
}

void main() {
  group('Phase 05 direct service status order', () {
    test('payment_received → on_the_way → arrived → started → completed', () {
      expect(
        JobStatusMapper.canTransition(
          JobStatusValue.paymentReceived,
          JobStatusValue.providerOnTheWay,
        ),
        isTrue,
      );
      expect(
        JobStatusMapper.canTransition(
          JobStatusValue.providerOnTheWay,
          JobStatusValue.providerArrived,
        ),
        isTrue,
      );
      expect(
        JobStatusMapper.canTransition(
          JobStatusValue.providerOnTheWay,
          JobStatusValue.workStarted,
        ),
        isFalse,
      );
      expect(
        JobStatusMapper.canTransition(
          JobStatusValue.providerArrived,
          JobStatusValue.workStarted,
        ),
        isTrue,
      );
      expect(
        JobStatusMapper.canTransition(
          JobStatusValue.workStarted,
          JobStatusValue.workCompleted,
        ),
        isTrue,
      );
    });

    test('providerActionTargetStatus follows Ulaştım then Başladım', () {
      expect(
        JobStatusMapper.providerActionTargetStatus(
          JobStatusValue.paymentReceived,
        ),
        JobStatusValue.providerOnTheWay,
      );
      expect(
        JobStatusMapper.providerActionTargetStatus(
          JobStatusValue.providerOnTheWay,
        ),
        JobStatusValue.providerArrived,
      );
      expect(
        JobStatusMapper.providerActionTargetStatus(
          JobStatusValue.providerArrived,
        ),
        JobStatusValue.workStarted,
      );
      expect(
        JobStatusMapper.providerActionButtonLabel(
          JobStatusValue.providerArrived,
        ),
        'Başladım',
      );
    });
  });

  group('Phase 05 resolver directives', () {
    test('Yola Çık after payment', () {
      final r = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:provider',
          workspace: 'provider',
          authenticatedUid: 'p1',
          assignmentActive: true,
          job: _directJob(
            status: JobStatusValue.paymentReceived,
            acceptedProviderId: 'p1',
          ),
        ),
      );
      expect(r.currentPrimaryActionKey, CurrentActionKeys.travelToJob);
      expect(r.addressAccess, AddressAccessClassification.fullAuthorized);
    });

    test('Başladım after arrived', () {
      final r = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:provider',
          workspace: 'provider',
          authenticatedUid: 'p1',
          assignmentActive: true,
          job: _directJob(
            status: JobStatusValue.providerArrived,
            acceptedProviderId: 'p1',
          ),
        ),
      );
      expect(r.currentPrimaryActionKey, CurrentActionKeys.startWork);
      expect(r.labelTr, 'Başladım');
    });

    test('customer waits while the usta types the code', () {
      final r = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          authenticatedUid: 'customer_1',
          job: _directJob(status: JobStatusValue.otpPending),
        ),
      );
      expect(r.currentPrimaryActionKey, CurrentActionKeys.waitForProvider);
      expect(r.isExecutable, isFalse);
    });
  });
}
