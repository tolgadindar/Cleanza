import 'package:flutter/foundation.dart';

import '../core/payment/payment_repository.dart';
import 'payment_verification_service.dart';

/// Provider-only escrow release request — never exposed to customers.
class ProviderPaymentReleaseService {
  ProviderPaymentReleaseService({
    PaymentVerificationService? verificationService,
    PaymentRepository? paymentRepository,
  }) : _verificationService =
           verificationService ?? PaymentVerificationService.instance,
       _paymentRepository = paymentRepository ?? const PaymentRepository();

  static final ProviderPaymentReleaseService instance =
      ProviderPaymentReleaseService();

  final PaymentVerificationService _verificationService;
  final PaymentRepository _paymentRepository;

  Future<void> requestRelease({required String jobId}) async {
    final verification = await _verificationService.verifyForJob(
      jobId: jobId,
      purpose: 'release',
    );
    if (!verification.valid) {
      throw PaymentVerificationException('Ödeme kaydı doğrulanamadı.');
    }
    final paymentIntentId = verification.paymentIntentId?.trim();
    if (paymentIntentId == null || paymentIntentId.isEmpty) {
      throw PaymentVerificationException('Ödeme kaydı bulunamadı.');
    }
    debugPrint(
      'PROVIDER_RELEASE_REQUEST jobId=$jobId paymentIntentId=$paymentIntentId',
    );
    await _paymentRepository.approveProviderRelease(
      paymentIntentId: paymentIntentId,
      jobId: jobId,
    );
  }
}
