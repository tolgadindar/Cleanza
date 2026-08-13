import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/job_cancellation.dart';
import 'package:cleanza/core/marketplace/job_lifecycle.dart';
import 'package:cleanza/models/job_card.dart';

JobCard _job({
  String status = JobLifecycleStatus.waitingOffers,
  PaymentStatus payment = PaymentStatus.odemeAlinmadi,
  String title = 'Acil: Elektrik',
}) {
  return JobCard(
    id: 'job-1',
    customerId: 'customer-1',
    title: title,
    description: 'Açıklama',
    category: 'Elektrik',
    location: 'Konak, İzmir',
    createdAt: DateTime.now(),
    firestoreStatus: status,
    paymentStatus: payment,
    urgency: JobUrgency.hemen,
  );
}

void main() {
  group('JobCancellation', () {
    test('customer can cancel waiting emergency job', () {
      final job = _job();
      expect(
        JobCancellation.canCustomerCancel(job, actorUid: job.customerId),
        isTrue,
      );
    });

    test('customer can cancel waiting normal job', () {
      final job = _job(
        title: 'Elektrik arızası',
        status: JobLifecycleStatus.waitingOffers,
      );
      expect(
        JobCancellation.canCustomerCancel(job, actorUid: job.customerId),
        isTrue,
      );
    });

    test('customer can cancel offer accepted before provider departure', () {
      final job = _job(status: JobLifecycleStatus.offerAccepted);
      expect(
        JobCancellation.canCustomerCancel(job, actorUid: job.customerId),
        isTrue,
      );
    });

    test('customer cannot cancel after provider is on the way', () {
      final job = _job(status: JobLifecycleStatus.providerOnTheWay);
      expect(
        JobCancellation.canCustomerCancel(job, actorUid: job.customerId),
        isFalse,
      );
    });

    test('cancel dialog copy is Turkish', () {
      expect(JobCancellation.buttonLabel, 'İşi Kapat / İptal Et');
      expect(JobCancellation.dialogBody, contains('talep kapatılır'));
    });
  });
}
