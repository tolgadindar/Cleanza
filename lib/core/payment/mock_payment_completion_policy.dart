import 'package:flutter/foundation.dart';

import '../../models/job_card.dart';
import '../marketplace/job_status_mapper.dart';

/// Mock payment job completion — skip real iyzico/escrow release.
class MockPaymentCompletionPolicy {
  MockPaymentCompletionPolicy._();

  static const testOtpCode = '123456';
  static const mockReleaseStatus = 'mock_released';
  static const mockPayoutStatus = 'mock_completed';

  static void log(String message) {
    debugPrint(message);
    if (kDebugMode) {
      print(message);
    }
  }

  static bool isMockPaymentJob(JobCard job) {
    return job.isMockPayment ||
        job.paymentStatus == PaymentStatus.mockPaid ||
        job.paymentProvider == 'mock';
  }

  static bool isRealIyzicoPayment(JobCard job) {
    if (isMockPaymentJob(job)) return false;
    final provider = job.paymentProvider?.trim().toLowerCase();
    if (provider == 'iyzico') return true;
    return job.paymentStatus == PaymentStatus.odemeAlindi ||
        job.paymentStatus == PaymentStatus.isTamamlandi;
  }

  static bool hasRealPaymentRecord(JobCard job) {
    // Extend when payment ids are stored on JobCard.
    return false;
  }

  static bool canCallRealPaymentRelease(JobCard job) {
    return isRealIyzicoPayment(job) && hasRealPaymentRecord(job);
  }

  static bool isAlreadyMockReleased(JobCard job) {
    return job.paymentReleaseStatus == mockReleaseStatus ||
        job.payoutStatus == mockPayoutStatus ||
        (job.paymentStage == PaymentStage.released &&
            isMockPaymentJob(job) &&
            JobStatusMapper.resolveStatus(job) == JobStatusValue.completed);
  }

  static String realPaymentMissingMessage() {
    return 'Ödeme kaydı bulunamadı. Lütfen admin desteği alın.';
  }
}
