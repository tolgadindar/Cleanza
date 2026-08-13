import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/customer_job_matcher.dart';
import 'package:cleanza/core/marketplace/emergency_job_categories.dart';
import 'package:cleanza/core/marketplace/job_action_policy.dart';
import 'package:cleanza/core/marketplace/job_kind.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/models/job_card.dart';

JobCard _job({
  required String status,
  PaymentStatus payment = PaymentStatus.odemeAlinmadi,
  JobUrgency urgency = JobUrgency.planli,
  DateTime? createdAt,
}) {
  return JobCard(
    id: 'job-1',
    customerId: 'customer-1',
    title: urgency == JobUrgency.hemen ? 'Acil: Elektrik' : 'Elektrik arızası',
    description: 'Açıklama yeterince uzun',
    category: 'Elektrik',
    location: 'Konak, İzmir',
    createdAt: createdAt ?? DateTime.now(),
    firestoreStatus: status,
    paymentStatus: payment,
    urgency: urgency,
  );
}

void main() {
  group('JobActionPolicy', () {
    test('customer can cancel normal job in allowed statuses', () {
      for (final status in [
        JobStatusValue.waitingOffers,
        JobStatusValue.offerReceived,
        JobStatusValue.paymentPending,
        JobStatusValue.offerAccepted,
      ]) {
        final job = _job(status: status);
        expect(
          JobActionPolicy.canCustomerCancel(job, actorUid: job.customerId),
          isTrue,
        );
        expect(
          JobActionPolicy.visibleActions(job, actorUid: job.customerId),
          contains(JobCustomerAction.cancelRequest),
        );
      }
    });

    test('customer can cancel emergency job in allowed statuses', () {
      final job = _job(
        status: JobStatusValue.waitingOffers,
        urgency: JobUrgency.hemen,
      );
      expect(JobKind.isEmergency(job), isTrue);
      expect(
        JobActionPolicy.canCustomerCancel(job, actorUid: job.customerId),
        isTrue,
      );
    });

    test(
      'provider on the way cannot be cancelled directly; shows cancel review',
      () {
        final job = _job(status: JobStatusValue.providerOnTheWay);
        expect(
          JobActionPolicy.canCustomerCancel(job, actorUid: job.customerId),
          isFalse,
        );
        expect(
          JobActionPolicy.shouldShowLateStagePolicyBanner(
            job,
            actorUid: job.customerId,
          ),
          isTrue,
        );
        expect(
          JobActionPolicy.visibleActions(job, actorUid: job.customerId),
          contains(JobCustomerAction.requestCancelReview),
        );
      },
    );

    test('completed job shows complaint option', () {
      final job = _job(status: JobStatusValue.completed);
      expect(JobActionPolicy.canCloseJob(job), isFalse);
      expect(
        JobActionPolicy.visibleActions(job),
        contains(JobCustomerAction.createComplaint),
      );
    });

    test('otp pending is provider-driven: customer only waits', () {
      final job = _job(status: JobStatusValue.otpPending);
      expect(JobActionPolicy.isAwaitingProviderOtp(job), isTrue);
      expect(
        JobActionPolicy.visibleActions(job),
        isNot(contains(JobCustomerAction.confirmOtp)),
      );
      expect(
        JobActionPolicy.visibleActions(job),
        isNot(contains(JobCustomerAction.completeJob)),
      );
    });

    test('completed job can be closed', () {
      final job = _job(status: JobStatusValue.customerCancelled);
      expect(JobActionPolicy.canCloseJob(job), isTrue);
      expect(
        JobActionPolicy.visibleActions(job),
        contains(JobCustomerAction.closeJob),
      );
    });

    test('invalid transitions are blocked safely', () {
      final job = _job(status: JobStatusValue.waitingOffers);
      expect(
        JobActionPolicy.validateTransition(job, JobStatusValue.workStarted),
        isFalse,
      );
      expect(
        JobActionPolicy.validateTransition(job, JobStatusValue.cancelled),
        isTrue,
      );
    });

    test('visibleActions never includes primary workflow actions', () {
      final offerJob = _job(status: JobStatusValue.offerReceived);
      expect(
        JobActionPolicy.visibleActions(offerJob),
        isNot(contains(JobCustomerAction.viewOffers)),
      );
      expect(
        JobActionPolicy.canPerform(offerJob, JobCustomerAction.viewOffers),
        isFalse,
      );
      final primary = JobActionPolicy.primaryDirective(offerJob);
      expect(primary.currentPrimaryActionKey, isNotEmpty);
      expect(primary.labelTr, isNotEmpty);
    });

    test('primaryDirective delegates to CurrentActionResolver', () {
      final pay = JobActionPolicy.primaryDirective(
        _job(status: JobStatusValue.paymentPending),
      );
      expect(pay.currentPrimaryActionKey, 'payment_initiate');
      expect(pay.isExecutable, isTrue);
    });
  });

  group('EmergencyJobCategories', () {
    test('allows only emergency-capable categories', () {
      expect(EmergencyJobCategories.isAllowed('Elektrik'), isTrue);
      expect(EmergencyJobCategories.isAllowed('Su Tesisatı'), isTrue);
      expect(EmergencyJobCategories.isAllowed('Boya Badana'), isFalse);
    });
  });

  group('CustomerJobMatcher history filtering', () {
    test('cancelled jobs move out of active list', () {
      final job = _job(status: JobStatusValue.cancelled);
      expect(CustomerJobMatcher.isActiveJob(job), isFalse);
      expect(CustomerJobMatcher.isHistoryJob(job), isTrue);
    });

    test('completed jobs move to history', () {
      final job = _job(status: JobStatusValue.completed);
      expect(CustomerJobMatcher.filterActiveJobs([job]), isEmpty);
      expect(CustomerJobMatcher.filterExpiredJobs([job]), isNotEmpty);
    });
  });
}
