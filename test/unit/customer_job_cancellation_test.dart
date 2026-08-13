import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/marketplace/job_action_policy.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/core/marketplace/customer_job_lifecycle.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/widgets/customer/customer_job_cancel_sheet.dart';

JobCard _job({required String status}) {
  return JobCard(
    id: 'job-1',
    customerId: 'cust-1',
    title: 'Test iş',
    description: 'Açıklama en az otuz karakter olmalıdır test.',
    category: 'Temizlik',
    city: 'İzmir',
    district: 'Konak',
    location: 'Konak, İzmir',
    createdAt: DateTime.now(),
    status: JobStatus.pending,
    firestoreStatus: status,
    paymentStatus: PaymentStatus.odemeAlinmadi,
  );
}

void main() {
  group('Customer cancellation eligibility', () {
    test('ready for offers can be cancelled by customer', () {
      final job = _job(status: JobStatusValue.readyForOffers);
      expect(JobActionPolicy.canCustomerCancel(job, actorUid: 'cust-1'), isTrue);
    });

    test('offer waiting can be cancelled by customer', () {
      final job = _job(status: JobStatusValue.offerWaiting);
      expect(JobActionPolicy.canCustomerCancel(job, actorUid: 'cust-1'), isTrue);
    });

    test('waiting offers job can be cancelled by customer', () {
      final job = _job(status: JobStatusValue.waitingOffers);
      expect(JobActionPolicy.canCustomerCancel(job, actorUid: 'cust-1'), isTrue);
    });

    test('discovery request open can be cancelled by customer', () {
      final job = _job(status: JobStatusValue.discoveryRequestOpen);
      expect(JobActionPolicy.canCustomerCancel(job, actorUid: 'cust-1'), isTrue);
    });

    test('project review required can be cancelled by customer', () {
      final job = _job(status: JobStatusValue.projectReviewRequired);
      expect(JobActionPolicy.canCustomerCancel(job, actorUid: 'cust-1'), isTrue);
      expect(
        JobActionPolicy.visibleActions(job, actorUid: 'cust-1'),
        contains(JobCustomerAction.cancelRequest),
      );
    });

    test('provider on the way requires review not free cancel', () {
      final job = _job(status: JobStatusValue.providerOnTheWay);
      expect(JobActionPolicy.canCustomerCancel(job, actorUid: 'cust-1'), isFalse);
      expect(
        JobActionPolicy.canCustomerRequestCancelReview(job, actorUid: 'cust-1'),
        isTrue,
      );
    });

    test('cancel error mapping hides raw exceptions', () {
      expect(
        customerCancelErrorMessage(Exception('permission-denied')),
        contains('tamamlanamadı'),
      );
      expect(
        customerCancelErrorMessage(Exception('NoSuchMethodError')),
        isNot(contains('NoSuchMethodError')),
      );
    });

    test('terminal cancelled job shows history action not wait guidance', () {
      final job = _job(status: JobStatusValue.cancelled);
      expect(JobActionPolicy.canCloseJob(job), isTrue);
      expect(
        JobActionPolicy.label(JobCustomerAction.closeJob),
        'İş Geçmişine Dön',
      );
      expect(JobActionPolicy.canCustomerCancel(job), isFalse);
    });

    test('open job remains cancellable', () {
      final job = _job(status: 'open');
      expect(CustomerJobLifecycle.isActive('open'), isTrue);
      expect(JobActionPolicy.canCustomerCancel(job, actorUid: 'cust-1'), isTrue);
    });
  });
}
