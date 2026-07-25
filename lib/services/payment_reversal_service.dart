import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';

/// Internal service-layer access to payment reversals — not customer UI.
class PaymentReversalService {
  PaymentReversalService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  static final PaymentReversalService instance = PaymentReversalService();

  final FirebaseFunctions _functions;

  Future<void> reversePayment({
    required String paymentIntentId,
    required String operation,
  }) async {
    final id = paymentIntentId.trim();
    final op = operation.trim().toLowerCase();
    if (id.isEmpty) {
      throw PaymentReversalException('Ödeme kaydı bulunamadı.');
    }
    if (op != 'cancel' && op != 'refund') {
      throw PaymentReversalException('Geçersiz ödeme işlemi.');
    }

    try {
      final callable = _functions.httpsCallable(
        'reverseIyzicoPayment',
        options: HttpsCallableOptions(timeout: const Duration(seconds: 60)),
      );
      await callable.call(<String, dynamic>{
        'paymentIntentId': id,
        'operation': op,
      });
      debugPrint('PAYMENT_REVERSAL_SUCCESS paymentIntentId=$id operation=$op');
    } on FirebaseFunctionsException catch (e, st) {
      debugPrint(
        'PAYMENT_REVERSAL_FAILED code=${e.code} message=${e.message}\n$st',
      );
      throw PaymentReversalException(
        'Ödeme işlemi tamamlanamadı. Lütfen daha sonra tekrar deneyin.',
      );
    }
  }
}

class PaymentReversalException implements Exception {
  PaymentReversalException(this.message);

  final String message;

  @override
  String toString() => message;
}
