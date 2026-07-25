import 'package:flutter/foundation.dart';

import '../../models/job_card.dart';
import '../../services/payment_verification_service.dart';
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

  static const compatibleIyzicoStates = <String>{
    'paid_held',
    'release_pending',
    'provider_release_approved',
  };

  /// Synchronous job hints only — never authoritative for release decisions.
  static bool hasPaymentLinkageHints(JobCard job) {
    if (isMockPaymentJob(job)) return false;
    if (!isRealIyzicoPayment(job)) return false;
    final paymentIntentId = job.paymentIntentId?.trim();
    final paymentState = job.paymentState?.trim().toLowerCase();
    return paymentIntentId != null &&
        paymentIntentId.isNotEmpty &&
        paymentState != null &&
        paymentState.isNotEmpty &&
        compatibleIyzicoStates.contains(paymentState);
  }

  @Deprecated('Use PaymentVerificationService.verifyForJob instead')
  static bool hasRealPaymentRecord(JobCard job) => false;

  static Future<bool> verifyRealPaymentForJob(
    String jobId, {
    String purpose = 'release',
  }) async {
    final result = await PaymentVerificationService.instance.verifyForJob(
      jobId: jobId,
      purpose: purpose,
    );
    return result.valid;
  }

  static bool canShowProviderReleaseRequest(JobCard job) {
    if (isMockPaymentJob(job)) return false;
    if (!isRealIyzicoPayment(job)) return false;
    if (!hasPaymentLinkageHints(job)) return false;
    final state = job.paymentState?.trim().toLowerCase();
    return state == 'paid_held' || state == 'release_pending';
  }

  static bool isAlreadyMockReleased(JobCard job) {
    return job.paymentReleaseStatus == mockReleaseStatus ||
        job.payoutStatus == mockPayoutStatus ||
        (job.paymentStage == PaymentStage.released &&
            isMockPaymentJob(job) &&
            JobStatusMapper.resolveStatus(job) == JobStatusValue.completed);
  }

  static bool isProviderReleaseCompleted(JobCard job) {
    return job.paymentState == 'provider_release_approved' ||
        job.paymentStage == PaymentStage.released;
  }

  static String realPaymentMissingMessage() {
    return 'Ödeme kaydı bulunamadı. Lütfen admin desteği alın.';
  }

  static String providerReleasePendingMessage() {
    return 'İş tamamlandı. Ödeme aktarımı usta tarafından talep edilecek.';
  }
}
