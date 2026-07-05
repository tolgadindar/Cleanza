import '../../models/job_card.dart';
import '../payment/payment_messages.dart';

enum CustomerJobStatusTone {
  neutral,
  success,
  warning,
  error,
}

class CustomerJobStatusMessage {
  const CustomerJobStatusMessage({
    required this.title,
    required this.body,
    required this.tone,
  });

  final String title;
  final String body;
  final CustomerJobStatusTone tone;
}

/// Builds a single customer-facing status/info message without duplication.
class CustomerJobStatusBanner {
  CustomerJobStatusBanner._();

  static CustomerJobStatusMessage? resolve(JobCard job) {
    if (job.paymentStage == PaymentStage.dispute) {
      return const CustomerJobStatusMessage(
        title: 'Keşif / İtiraz Süreci',
        body:
            'Fiziki keşif veya itiraz sürecindesiniz. Ödeme güncellenene kadar bilgiler sınırlı kalabilir.',
        tone: CustomerJobStatusTone.warning,
      );
    }

    if (job.status == JobStatus.completed &&
        job.paymentStage == PaymentStage.releaseable) {
      return const CustomerJobStatusMessage(
        title: 'İş Tamamlandı',
        body: 'İş tamamlandı. Ödemeyi onaylayarak ustaya aktarabilirsiniz.',
        tone: CustomerJobStatusTone.success,
      );
    }

    if (job.paymentStatus == PaymentStatus.odemeAlinmadi) {
      return const CustomerJobStatusMessage(
        title: 'Bilgilendirme',
        body:
            'Tam adres ve iletişim bilgileri, teklifi onaylayıp ödeme tamamlandıktan sonra açılır. Gelen tekliflerde usta profil özetini inceleyebilirsiniz.',
        tone: CustomerJobStatusTone.neutral,
      );
    }

    if (job.paymentStage == PaymentStage.inProgress) {
      return const CustomerJobStatusMessage(
        title: 'Ödeme Alındı',
        body: 'Ödemeniz güvenli kasada tutuluyor. İş tamamlandığında onaylayabilirsiniz.',
        tone: CustomerJobStatusTone.success,
      );
    }

    if (job.paymentStage == PaymentStage.released) {
      return const CustomerJobStatusMessage(
        title: 'Ödeme Aktarıldı',
        body: 'İş kapandı ve ödeme ustaya aktarıldı.',
        tone: CustomerJobStatusTone.success,
      );
    }

    return null;
  }

  static String paymentStageLabel(PaymentStage stage) {
    return switch (stage) {
      PaymentStage.cleanzaEscrow => PaymentMessages.waiting,
      PaymentStage.inProgress => PaymentMessages.received,
      PaymentStage.releaseable => 'Onay bekleniyor',
      PaymentStage.released => 'Tamamlandı',
      PaymentStage.dispute => 'Keşif / İtiraz',
    };
  }
}
