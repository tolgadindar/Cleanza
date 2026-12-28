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
    id: 'job_phase10',
    customerId: customerId,
    title: 'Phase 10 Job',
    description: 'Evidence/OTP gate',
    category: 'Temizlik',
    location: 'Konak, İzmir',
    createdAt: DateTime(2026, 7, 19),
    firestoreStatus: status,
    isTestData: true,
    testRunId: 'run_phase10',
    acceptedProviderId: providerId,
    providerId: providerId,
    paymentStatus: PaymentStatus.mockPaid,
    isMockPayment: true,
  );
}

void main() {
  group('Phase 10 address revocation', () {
    test('provider cannot see full address after completed', () {
      final job = _job(status: JobStatusValue.completed);
      expect(
        AddressVisibilityPolicy.canViewFullAddress(job, viewerUid: 'prov_1'),
        isFalse,
      );
    });

    test('customer still sees address after completed', () {
      final job = _job(status: JobStatusValue.completed);
      expect(
        AddressVisibilityPolicy.canViewFullAddress(
          job,
          viewerUid: 'cust_1',
          isCustomerViewer: true,
        ),
        isTrue,
      );
    });

    test('provider can see address while otp_pending', () {
      final job = _job(status: JobStatusValue.otpPending);
      expect(
        AddressVisibilityPolicy.canViewFullAddress(job, viewerUid: 'prov_1'),
        isTrue,
      );
    });
  });

  group('Phase 10 current action', () {
    test('work_completed → quality approve, not OTP', () {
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
    });

    test('otp_pending → customer waits, the usta types the code', () {
      final r = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          authenticatedUid: 'cust_1',
          job: _job(status: JobStatusValue.otpPending),
        ),
      );
      expect(r.currentPrimaryActionKey, CurrentActionKeys.waitForProvider);
    });

    test('correction_required → provider submit correction', () {
      final r = CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: 'supertest:provider',
          workspace: 'provider',
          authenticatedUid: 'prov_1',
          assignmentActive: true,
          job: _job(status: JobStatusValue.correctionRequired),
        ),
      );
      expect(r.currentPrimaryActionKey, CurrentActionKeys.submitCorrection);
    });
  });

  group('Phase 10 status mapping', () {
    test('maps correction statuses', () {
      expect(
        JobStatusMapper.normalize('correction_required'),
        JobStatusValue.correctionRequired,
      );
      expect(
        JobStatusMapper.normalize('correction_resubmitted'),
        JobStatusValue.correctionResubmitted,
      );
    });
  });
}
