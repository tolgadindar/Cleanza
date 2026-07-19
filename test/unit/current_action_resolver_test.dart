import 'package:cleanza/core/execution/current_step.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/core/orchestration/canonical_action_registry.dart';
import 'package:cleanza/core/orchestration/current_action_facade.dart';
import 'package:cleanza/core/orchestration/current_action_resolver.dart';
import 'package:cleanza/core/orchestration/current_action_result.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:flutter_test/flutter_test.dart';

JobCard _job({
  required String status,
  String id = 'job-1',
  String customerId = 'customer-1',
  String? acceptedProviderId,
  bool isTestData = true,
  String? testRunId = 'run-1',
}) {
  return JobCard(
    id: id,
    customerId: customerId,
    title: 'Banyo Tadilatı',
    description: 'Test açıklaması yeterince uzun',
    category: 'Tadilat',
    location: 'Alsancak, Konak, İzmir',
    createdAt: DateTime(2026, 1, 1),
    firestoreStatus: status,
    acceptedProviderId: acceptedProviderId,
    isTestData: isTestData,
    testRunId: testRunId,
  );
}

CurrentActionResolveContext _ctx({
  required String actorKey,
  required String workspace,
  JobCard? job,
  String? uid = 'customer-1',
  bool legalSatisfied = true,
  bool assignmentActive = false,
  bool conflict = false,
  bool subjectMissing = false,
  bool wrongActor = false,
  bool wrongWorkspace = false,
  bool wrongOrg = false,
  bool unassigned = false,
  bool hasBefore = false,
  bool hasAfter = false,
}) {
  return CurrentActionResolveContext(
    authenticatedUid: uid,
    actorKey: actorKey,
    workspace: workspace,
    subjectType: job != null ? 'job' : 'workspace',
    subjectId: job?.id,
    job: job,
    legalSatisfied: legalSatisfied,
    assignmentActive: assignmentActive,
    conflictDetected: conflict,
    subjectMissing: subjectMissing,
    wrongActor: wrongActor,
    wrongWorkspace: wrongWorkspace,
    wrongOrganization: wrongOrg,
    unassignedMember: unassigned,
    hasBeforeEvidence: hasBefore,
    hasAfterEvidence: hasAfter,
    isTestData: job?.isTestData == true,
    testRunId: job?.testRunId,
    isAuthenticated: true,
  );
}

void main() {
  group('CurrentActionResolver table', () {
    final cases =
        <
          ({
            String name,
            CurrentActionResolveContext ctx,
            String expectAction,
            bool executable,
          })
        >[
          (
            name: 'clean workspace customer',
            ctx: _ctx(actorKey: 'supertest:customer', workspace: 'customer'),
            expectAction: CurrentActionKeys.createRequest,
            executable: true,
          ),
          (
            name: 'subject missing',
            ctx: _ctx(
              actorKey: 'supertest:customer',
              workspace: 'customer',
              subjectMissing: true,
            ),
            expectAction: CurrentActionKeys.cleanWorkspace,
            executable: false,
          ),
          (
            name: 'conflict blocked',
            ctx: _ctx(
              actorKey: 'supertest:customer',
              workspace: 'customer',
              conflict: true,
              job: _job(status: JobStatusValue.waitingOffers),
            ),
            expectAction: CurrentActionKeys.blockedConflict,
            executable: false,
          ),
          (
            name: 'wrong actor',
            ctx: _ctx(
              actorKey: 'supertest:provider',
              workspace: 'provider',
              wrongActor: true,
              job: _job(status: JobStatusValue.offerAccepted),
            ),
            expectAction: CurrentActionKeys.blockedUnauthorized,
            executable: false,
          ),
          (
            name: 'wrong workspace',
            ctx: _ctx(
              actorKey: 'supertest:customer',
              workspace: 'customer',
              wrongWorkspace: true,
            ),
            expectAction: CurrentActionKeys.blockedUnauthorized,
            executable: false,
          ),
          (
            name: 'wrong organization',
            ctx: _ctx(
              actorKey: 'supertest:corporate',
              workspace: 'corporate',
              wrongOrg: true,
            ),
            expectAction: CurrentActionKeys.blockedUnauthorized,
            executable: false,
          ),
          (
            name: 'unassigned member',
            ctx: _ctx(
              actorKey: 'supertest:team_member',
              workspace: 'team_member',
              unassigned: true,
            ),
            expectAction: CurrentActionKeys.blockedUnauthorized,
            executable: false,
          ),
          (
            name: 'legal missing → review contracts',
            ctx: _ctx(
              actorKey: 'supertest:customer',
              workspace: 'customer',
              legalSatisfied: false,
              job: _job(status: JobStatusValue.paymentPending),
            ),
            expectAction: CurrentActionKeys.reviewContracts,
            executable: true,
          ),
          (
            name: 'payment pending executable',
            ctx: _ctx(
              actorKey: 'supertest:customer',
              workspace: 'customer',
              job: _job(status: JobStatusValue.paymentPending),
            ),
            expectAction: CurrentActionKeys.completePayment,
            executable: true,
          ),
          (
            name: 'waiting offers non-executable',
            ctx: _ctx(
              actorKey: 'supertest:customer',
              workspace: 'customer',
              job: _job(status: JobStatusValue.waitingOffers),
            ),
            expectAction: CurrentActionKeys.waitForOffers,
            executable: false,
          ),
          (
            name: 'offer received review',
            ctx: _ctx(
              actorKey: 'supertest:customer',
              workspace: 'customer',
              job: _job(status: JobStatusValue.offerReceived),
            ),
            expectAction: CurrentActionKeys.reviewOffers,
            executable: true,
          ),
          (
            name: 'discovery pay',
            ctx: _ctx(
              actorKey: 'supertest:customer',
              workspace: 'customer',
              job: _job(status: JobStatusValue.discoveryPaymentPending),
            ),
            expectAction: CurrentActionKeys.discoveryPay,
            executable: true,
          ),
          (
            name: 'terminal summary',
            ctx: _ctx(
              actorKey: 'supertest:customer',
              workspace: 'customer',
              job: _job(status: JobStatusValue.completed),
            ),
            expectAction: CurrentActionKeys.viewCompletedSummary,
            executable: true,
          ),
          (
            name: 'provider Yola Çık before Ulaştım',
            ctx: _ctx(
              actorKey: 'supertest:provider',
              workspace: 'provider',
              uid: 'provider-1',
              assignmentActive: true,
              job: _job(
                status: JobStatusValue.offerAccepted,
                acceptedProviderId: 'provider-1',
              ),
            ),
            expectAction: CurrentActionKeys.travelToJob,
            executable: true,
          ),
          (
            name: 'provider Ulaştım only after en route',
            ctx: _ctx(
              actorKey: 'supertest:provider',
              workspace: 'provider',
              uid: 'provider-1',
              assignmentActive: true,
              job: _job(
                status: JobStatusValue.providerOnTheWay,
                acceptedProviderId: 'provider-1',
              ),
            ),
            expectAction: CurrentActionKeys.arriveAtJob,
            executable: true,
          ),
          (
            name: 'provider Başladım only after arrived',
            ctx: _ctx(
              actorKey: 'supertest:provider',
              workspace: 'provider',
              uid: 'provider-1',
              assignmentActive: true,
              job: _job(
                status: JobStatusValue.providerArrived,
                acceptedProviderId: 'provider-1',
              ),
            ),
            expectAction: CurrentActionKeys.startWork,
            executable: true,
          ),
          (
            name: 'provider wrong assignee denied',
            ctx: _ctx(
              actorKey: 'supertest:provider',
              workspace: 'provider',
              uid: 'other-provider',
              job: _job(
                status: JobStatusValue.offerAccepted,
                acceptedProviderId: 'provider-1',
              ),
            ),
            expectAction: CurrentActionKeys.blockedUnauthorized,
            executable: false,
          ),
          (
            name: 'operator discovery depart',
            ctx: _ctx(
              actorKey: 'supertest:discovery_operator',
              workspace: 'discovery',
              uid: 'op-1',
              assignmentActive: true,
              job: _job(status: JobStatusValue.discoveryPaidAssigned),
            ),
            expectAction: 'discovery_depart',
            executable: true,
          ),
          (
            name: 'team member waits assignment',
            ctx: _ctx(
              actorKey: 'supertest:team_member',
              workspace: 'team_member',
              job: _job(status: JobStatusValue.offerAccepted),
            ),
            expectAction: CurrentActionKeys.waitForAssignment,
            executable: false,
          ),
          (
            name: 'address locality before authorization',
            ctx: _ctx(
              actorKey: 'supertest:provider',
              workspace: 'provider',
              uid: 'provider-1',
              job: _job(status: JobStatusValue.waitingOffers),
            ),
            expectAction: CurrentActionKeys.offerSubmit,
            executable: true,
          ),
        ];

    for (final c in cases) {
      test(c.name, () {
        final r = CurrentActionResolver.resolve(c.ctx);
        expect(r.currentPrimaryActionKey, c.expectAction, reason: c.name);
        expect(r.isExecutable, c.executable, reason: c.name);
        expect(r.labelTr, isNotEmpty);
        expect(r.descriptionTr, isNotEmpty);
        final ui = r.toSafeUiMap();
        expect(ui.containsKey('authenticatedUid'), isFalse);
        expect(ui['labelTr'], isNot(contains('firebase')));
        expect(ui.toString().toLowerCase(), isNot(contains('stack')));
      });
    }

    test('null never returned — unknown state blocked', () {
      final r = CurrentActionResolver.resolve(
        const CurrentActionResolveContext(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          subjectType: 'job',
          subjectId: 'x',
          canonicalStateKey: '',
        ),
      );
      expect(r.currentPrimaryActionKey, CurrentActionKeys.blockedUnknown);
      expect(r.isExecutable, isFalse);
    });

    test('legal acceptance does not imply business execute', () {
      final pending = CurrentActionResolver.resolve(
        _ctx(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          legalSatisfied: false,
          job: _job(status: JobStatusValue.paymentPending),
        ),
      );
      expect(
        pending.currentPrimaryActionKey,
        CurrentActionKeys.reviewContracts,
      );

      final after = CurrentActionResolver.resolve(
        _ctx(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          legalSatisfied: true,
          job: _job(status: JobStatusValue.paymentPending),
        ),
      );
      expect(after.currentPrimaryActionKey, CurrentActionKeys.completePayment);
      expect(after.isExecutable, isTrue);
      // Still not auto-paid — payment remains explicit executable action.
      expect(after.paymentPrerequisite, PrerequisiteStatus.missing);
    });

    test('same uid different actors separate', () {
      final job = _job(
        status: JobStatusValue.offerAccepted,
        acceptedProviderId: 'uid-1',
      );
      final customer = CurrentActionResolver.resolve(
        _ctx(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          uid: 'uid-1',
          job: job,
        ),
      );
      final provider = CurrentActionResolver.resolve(
        _ctx(
          actorKey: 'supertest:provider',
          workspace: 'provider',
          uid: 'uid-1',
          assignmentActive: true,
          job: job,
        ),
      );
      expect(
        customer.currentPrimaryActionKey,
        isNot(provider.currentPrimaryActionKey),
      );
    });

    test('persona switch recalculates', () {
      final job = _job(status: JobStatusValue.discoveryPaymentPending);
      final a = CurrentActionResolver.fromJob(
        job,
        base: _ctx(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          job: job,
        ),
      );
      final b = CurrentActionResolver.fromJob(
        job,
        base: _ctx(
          actorKey: 'supertest:discovery_operator',
          workspace: 'discovery',
          job: job,
        ),
      );
      expect(a.currentPrimaryActionKey, CurrentActionKeys.discoveryPay);
      expect(b.currentPrimaryActionKey, CurrentActionKeys.waitForPayment);
    });

    test('refresh stability — identical inputs identical directive', () {
      final ctx = _ctx(
        actorKey: 'supertest:customer',
        workspace: 'customer',
        job: _job(status: JobStatusValue.waitingOffers),
      );
      final a = CurrentActionResolver.resolve(ctx);
      final b = CurrentActionResolver.resolve(ctx);
      expect(a.currentPrimaryActionKey, b.currentPrimaryActionKey);
      expect(a.isExecutable, b.isExecutable);
      expect(a.labelTr, b.labelTr);
    });

    test('field step maps Yola Çık sequence', () {
      final facts = AssignmentStepFacts(
        assignmentId: 'a1',
        memberId: 'm1',
        assignmentStatus: 'accepted',
        acceptedAt: DateTime(2026, 1, 1),
        parentJobId: 'p1',
      );
      final step = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:team_member',
          workspace: 'team_member',
          authenticatedUid: 'm1',
          assignmentFacts: facts,
          fieldRole: CurrentStepActorRole.worker,
          assignmentActive: true,
        ),
      );
      expect(step.currentPrimaryActionKey, CurrentActionKeys.travelToJob);
      expect(step.isExecutable, isTrue);
    });

    test('premature OTP blocked via field step before complete', () {
      final facts = AssignmentStepFacts(
        assignmentId: 'a1',
        memberId: 'm1',
        assignmentStatus: 'in_progress',
        acceptedAt: DateTime(2026, 1, 1),
        enRouteAt: DateTime(2026, 1, 1),
        arrivedAt: DateTime(2026, 1, 1),
        startedAt: DateTime(2026, 1, 1),
        hasBeforeEvidence: true,
        hasAfterEvidence: false,
        parentJobId: 'p1',
      );
      final step = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          authenticatedUid: 'customer-1',
          assignmentFacts: facts,
          fieldRole: CurrentStepActorRole.customer,
        ),
      );
      expect(step.currentPrimaryActionKey, isNot(CurrentActionKeys.enterOtp));
      expect(step.isExecutable, isFalse);
    });

    test('address full only when authorized classification', () {
      final before = CurrentActionResolver.resolve(
        _ctx(
          actorKey: 'supertest:provider',
          workspace: 'provider',
          uid: 'provider-1',
          job: _job(status: JobStatusValue.waitingOffers),
        ),
      );
      expect(before.addressAccess, AddressAccessClassification.localityOnly);
      expect(
        before.secondaryUtilityIds,
        isNot(contains(CurrentActionKeys.secondaryMapsGoogle)),
      );

      final after = CurrentActionResolver.resolve(
        _ctx(
          actorKey: 'supertest:provider',
          workspace: 'provider',
          uid: 'provider-1',
          assignmentActive: true,
          job: _job(
            status: JobStatusValue.offerAccepted,
            acceptedProviderId: 'provider-1',
          ),
        ),
      );
      expect(after.addressAccess, AddressAccessClassification.fullAuthorized);
      expect(
        after.secondaryUtilityIds,
        contains(CurrentActionKeys.secondaryMapsGoogle),
      );
    });

    test('canonical action ids valid where registered', () {
      final r = CurrentActionResolver.resolve(
        _ctx(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          job: _job(status: JobStatusValue.paymentPending),
        ),
      );
      expect(
        CanonicalActionRegistry.byId(r.currentPrimaryActionKey),
        isNotNull,
      );
      expect(r.labelTr, isNot(equals(r.currentPrimaryActionKey)));
    });

    test('safe ui map hides internal ids', () {
      final r = CurrentActionResolver.resolve(
        _ctx(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          uid: 'secret-uid',
          job: _job(status: JobStatusValue.completed, testRunId: 'secret-run'),
        ),
      );
      final s = r.toSafeUiMap().toString();
      expect(s, isNot(contains('secret-uid')));
      expect(s, isNot(contains('secret-run')));
    });

    test('facade still resolves request_submit', () {
      final snap = CurrentActionFacade.customerRequestSubmit(
        workspace: 'customer',
      );
      expect(snap.primaryActionId, 'request_submit');
    });
  });
}
