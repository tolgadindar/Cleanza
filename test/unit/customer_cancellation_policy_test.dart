import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/marketplace/customer_cancellation_policy.dart';
import 'package:cleanza/core/marketplace/job_action_policy.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/models/job_card.dart';

JobCard _job({
  required String status,
  String customerId = 'cust-1',
  String? organizationId,
}) {
  return JobCard(
    id: 'job-1',
    customerId: customerId,
    title: 'Test iş',
    description: 'Açıklama en az otuz karakter olmalıdır test.',
    category: 'Su Tesisatı',
    city: 'İzmir',
    district: 'Konak',
    location: 'Konak, İzmir',
    createdAt: DateTime.now(),
    status: JobStatus.pending,
    firestoreStatus: status,
    paymentStatus: PaymentStatus.odemeAlinmadi,
    organizationId: organizationId,
  );
}

void main() {
  group('CustomerCancellationPolicy', () {
    test('project review required shows direct cancel', () {
      final job = _job(status: JobStatusValue.projectReviewRequired);
      final decision = CustomerCancellationPolicy.evaluate(
        job: job,
        actorUid: 'cust-1',
      );
      expect(decision.visible, isTrue);
      expect(decision.mode, CustomerCancellationMode.directCancel);
      expect(decision.primaryLabel, 'Talebi İptal Et');
      expect(JobActionPolicy.visibleActions(job, actorUid: 'cust-1'),
          contains(JobCustomerAction.cancelRequest));
    });

    test('waiting offers shows direct cancel', () {
      final job = _job(status: JobStatusValue.waitingOffers);
      expect(CustomerCancellationPolicy.isVisible(job, actorUid: 'cust-1'), isTrue);
    });

    test('discovery request open shows direct cancel', () {
      final job = _job(status: JobStatusValue.discoveryRequestOpen);
      expect(CustomerCancellationPolicy.canDirectCancel(job, actorUid: 'cust-1'),
          isTrue);
    });

    test('provider on the way shows review cancel', () {
      final job = _job(status: JobStatusValue.providerOnTheWay);
      final decision = CustomerCancellationPolicy.evaluate(
        job: job,
        actorUid: 'cust-1',
      );
      expect(decision.visible, isTrue);
      expect(decision.mode, CustomerCancellationMode.requestReview);
    });

    test('terminal cancelled hides action', () {
      final job = _job(status: JobStatusValue.cancelled);
      expect(CustomerCancellationPolicy.isVisible(job, actorUid: 'cust-1'),
          isFalse);
    });

    test('completed hides cancel', () {
      final job = _job(status: JobStatusValue.completed);
      expect(CustomerCancellationPolicy.isVisible(job, actorUid: 'cust-1'),
          isFalse);
    });

    test('ownership enforced', () {
      final job = _job(status: JobStatusValue.waitingOffers);
      expect(CustomerCancellationPolicy.isVisible(job, actorUid: 'other'),
          isFalse);
    });

    test('corporate approver may cancel org job', () {
      final job = _job(
        status: JobStatusValue.projectReviewRequired,
        customerId: 'creator-1',
        organizationId: 'org-1',
      );
      expect(
        CustomerCancellationPolicy.isVisible(
          job,
          actorUid: 'approver-1',
          corporateMembershipRole: 'approver',
        ),
        isTrue,
      );
      expect(
        CustomerCancellationPolicy.isVisible(
          job,
          actorUid: 'viewer-1',
          corporateMembershipRole: 'viewer',
        ),
        isFalse,
      );
    });

    test('open normalizes to waiting offers and is cancellable', () {
      final job = _job(status: 'open');
      expect(CustomerCancellationPolicy.canDirectCancel(job, actorUid: 'cust-1'),
          isTrue);
    });

    test('work started requires review not direct cancel', () {
      final job = _job(status: JobStatusValue.workStarted);
      expect(CustomerCancellationPolicy.canDirectCancel(job, actorUid: 'cust-1'),
          isFalse);
      expect(
        CustomerCancellationPolicy.canRequestReview(job, actorUid: 'cust-1'),
        isTrue,
      );
    });
  });
}
