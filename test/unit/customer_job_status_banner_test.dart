import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/customer_job_status_banner.dart';
import 'package:cleanza/models/job_card.dart';

JobCard _job({
  PaymentStatus paymentStatus = PaymentStatus.odemeAlinmadi,
  PaymentStage paymentStage = PaymentStage.cleanzaEscrow,
  JobStatus status = JobStatus.pending,
}) {
  return JobCard(
    id: 'job1',
    customerId: 'c1',
    title: 'Elektrik arızası',
    description: 'Priz çalışmıyor.',
    category: 'Elektrik',
    location: 'Konak, İzmir',
    createdAt: DateTime.now(),
    paymentStatus: paymentStatus,
    paymentStage: paymentStage,
    status: status,
  );
}

void main() {
  group('CustomerJobStatusBanner', () {
    test('returns single neutral info message before payment', () {
      final message = CustomerJobStatusBanner.resolve(_job());

      expect(message, isNotNull);
      expect(message!.title, 'Bilgilendirme');
      expect(message.tone, CustomerJobStatusTone.neutral);
      expect(message.body, contains('Tam adres'));
      expect(message.body, contains('Gelen tekliflerde'));
    });

    test('does not repeat address lock wording in payment stage label', () {
      final label = CustomerJobStatusBanner.paymentStageLabel(PaymentStage.cleanzaEscrow);

      expect(label, 'Ödeme bekleniyor');
      expect(label.toLowerCase(), isNot(contains('adres')));
    });

    test('uses success tone after payment received', () {
      final message = CustomerJobStatusBanner.resolve(
        _job(
          paymentStatus: PaymentStatus.odemeAlindi,
          paymentStage: PaymentStage.inProgress,
        ),
      );

      expect(message?.tone, CustomerJobStatusTone.success);
      expect(message?.body, contains('güvenli kasada'));
    });
  });
}
