import 'package:cleanza/core/marketplace/address_visibility_policy.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/core/orchestration/current_action_resolver.dart';
import 'package:cleanza/core/orchestration/current_action_result.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:flutter_test/flutter_test.dart';

JobCard _job({
  required String status,
  String customerId = 'cust_1',
  String providerId = 'prov_1',
}) {
  return JobCard(
    id: 'job_phase10_widget',
    customerId: customerId,
    title: 'Phase 10 Widget',
    description: 'Navigation/current-action',
    category: 'Temizlik',
    location: 'Konak, İzmir',
    createdAt: DateTime(2026, 7, 19),
    firestoreStatus: status,
    isTestData: true,
    testRunId: 'run_phase10_widget',
    acceptedProviderId: providerId,
    providerId: providerId,
    paymentStatus: PaymentStatus.mockPaid,
    isMockPayment: true,
  );
}

void main() {
  group('Phase 10 widget/navigation current-action contract', () {
    test('Bitirdim/work_completed is review, not OTP/final success', () {
      final r = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          authenticatedUid: 'cust_1',
          job: _job(status: JobStatusValue.workCompleted),
        ),
      );
      expect(r.currentPrimaryActionKey, CurrentActionKeys.approveQuality);
      expect(r.currentPrimaryActionKey, isNot(CurrentActionKeys.enterOtp));
      expect(
        r.currentPrimaryActionKey,
        isNot(CurrentActionKeys.viewCompletedSummary),
      );
      expect(r.labelTr.toLowerCase(), isNot(contains('tamamlandı başarı')));
    });

    test('OTP hidden until otp_pending', () {
      final waiting = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          authenticatedUid: 'cust_1',
          job: _job(status: JobStatusValue.workStarted),
        ),
      );
      expect(
        waiting.currentPrimaryActionKey,
        isNot(CurrentActionKeys.enterOtp),
      );

      final eligible = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          authenticatedUid: 'cust_1',
          job: _job(status: JobStatusValue.otpPending),
        ),
      );
      // The usta types the code; the customer reads it out (2026-10-07).
      expect(eligible.currentPrimaryActionKey, CurrentActionKeys.waitForProvider);
      expect(eligible.descriptionTr, contains('ustanıza söyleyin'));
    });

    test('open correction shows submitCorrection to provider only', () {
      final provider = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:provider',
          workspace: 'provider',
          authenticatedUid: 'prov_1',
          assignmentActive: true,
          job: _job(status: JobStatusValue.correctionRequired),
        ),
      );
      expect(
        provider.currentPrimaryActionKey,
        CurrentActionKeys.submitCorrection,
      );

      final customer = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          authenticatedUid: 'cust_1',
          job: _job(status: JobStatusValue.correctionRequired),
        ),
      );
      expect(
        customer.currentPrimaryActionKey,
        CurrentActionKeys.waitForCorrection,
      );
      expect(
        customer.currentPrimaryActionKey,
        isNot(CurrentActionKeys.approveQuality),
      );
    });

    test('provider waits for customer after work_completed (no OTP forge)', () {
      final r = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:provider',
          workspace: 'provider',
          authenticatedUid: 'prov_1',
          assignmentActive: true,
          job: _job(status: JobStatusValue.workCompleted),
        ),
      );
      expect(r.currentPrimaryActionKey, CurrentActionKeys.waitForCustomer);
      expect(r.isExecutable, isFalse);
    });

    test('closed state removes execution actions and address for provider', () {
      final job = _job(status: JobStatusValue.completed);
      final r = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:provider',
          workspace: 'provider',
          authenticatedUid: 'prov_1',
          job: job,
        ),
      );
      expect(r.currentPrimaryActionKey, CurrentActionKeys.viewCompletedSummary);
      expect(
        AddressVisibilityPolicy.canViewFullAddress(job, viewerUid: 'prov_1'),
        isFalse,
      );
    });

    test('Turkish labels avoid raw Firebase tokens', () {
      final r = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          authenticatedUid: 'cust_1',
          job: _job(status: JobStatusValue.otpPending),
        ),
      );
      final blob = '${r.labelTr} ${r.descriptionTr}'.toLowerCase();
      expect(blob.contains('firebase'), isFalse);
      expect(blob.contains('permission-denied'), isFalse);
      expect(blob.contains('stack'), isFalse);
    });

    test(
      'refresh reconstruction: same status → same current action (no replay)',
      () {
        final ctx = CurrentActionResolveContext(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          authenticatedUid: 'cust_1',
          job: _job(status: JobStatusValue.workCompleted),
        );
        final a = CurrentActionResolver.resolve(ctx);
        final b = CurrentActionResolver.resolve(ctx);
        expect(a.currentPrimaryActionKey, b.currentPrimaryActionKey);
        expect(a.currentPrimaryActionKey, CurrentActionKeys.approveQuality);
      },
    );

    test('regulated missing-report style blocker uses non-OTP action', () {
      // Until report/review complete, job stays work_completed → quality/review, not OTP.
      final r = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          authenticatedUid: 'cust_1',
          job: _job(status: JobStatusValue.workCompleted),
        ),
      );
      expect(r.currentPrimaryActionKey, isNot(CurrentActionKeys.enterOtp));
    });
  });
}
