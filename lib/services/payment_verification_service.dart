import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';

class PaymentVerificationResult {
  const PaymentVerificationResult({
    required this.valid,
    required this.jobId,
    this.paymentIntentId,
    this.offerId,
    this.providerId,
    this.state,
    this.purpose,
  });

  final bool valid;
  final String jobId;
  final String? paymentIntentId;
  final String? offerId;
  final String? providerId;
  final String? state;
  final String? purpose;
}

class PaymentVerificationException implements Exception {
  PaymentVerificationException(this.message);

  final String message;

  @override
  String toString() => message;
}

/// Server-authoritative payment/job linkage verification.
class PaymentVerificationService {
  PaymentVerificationService({FirebaseFunctions? functions})
    : _functions =
          functions ??
          FirebaseFunctions.instanceFor(region: _region);

  static final PaymentVerificationService instance =
      PaymentVerificationService();

  final FirebaseFunctions _functions;
  static const _region = 'us-central1';

  Future<PaymentVerificationResult> verifyForJob({
    required String jobId,
    String purpose = 'display',
  }) async {
    final normalizedJobId = jobId.trim();
    if (normalizedJobId.isEmpty) {
      throw PaymentVerificationException('İş bilgisi bulunamadı.');
    }

    try {
      final callable = _functions.httpsCallable(
        'verifyIyzicoPaymentForJob',
        options: HttpsCallableOptions(timeout: const Duration(seconds: 30)),
      );
      final result = await callable.call(<String, dynamic>{
        'jobId': normalizedJobId,
        'purpose': purpose,
      });
      final data = result.data;
      if (data is! Map) {
        throw PaymentVerificationException('Ödeme kaydı doğrulanamadı.');
      }
      return PaymentVerificationResult(
        valid: data['valid'] == true,
        jobId: normalizedJobId,
        paymentIntentId: data['paymentIntentId'] as String?,
        offerId: data['offerId'] as String?,
        providerId: data['providerId'] as String?,
        state: data['state'] as String?,
        purpose: data['purpose'] as String?,
      );
    } on FirebaseFunctionsException catch (error, stack) {
      debugPrint(
        'PAYMENT_VERIFY_FAILED code=${error.code} message=${error.message}\n$stack',
      );
      throw PaymentVerificationException('Ödeme kaydı doğrulanamadı.');
    }
  }
}
