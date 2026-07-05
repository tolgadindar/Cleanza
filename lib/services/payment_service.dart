import 'package:flutter/material.dart';

import '../core/payment/payment_messages.dart';
import '../core/payment/payment_repository.dart';
import '../core/payment/payment_status.dart';
import '../core/payment/payment_transaction.dart';
import '../utils/feedback_utils.dart';

/// Provider-neutral payment entry point. Checkout is disabled until iyzico integration.
class PaymentService {
  PaymentService({PaymentRepository? repository})
      : _repository = repository ?? const PaymentRepository();

  static final PaymentService instance = PaymentService();

  final PaymentRepository _repository;

  Future<PaymentTransaction> startCheckout(PaymentCheckoutRequest request) {
    return _repository.startCheckout(request);
  }

  Future<bool> tryStartCheckout(
    BuildContext context, {
    required PaymentCheckoutRequest request,
  }) async {
    final transaction = await _repository.startCheckout(request);
    if (!context.mounted) return false;

    if (transaction.status == PaymentCheckoutStatus.unavailable) {
      showThemedSnackBar(
        context,
        transaction.message ?? PaymentMessages.checkoutUnavailable,
        type: FeedbackType.info,
      );
      return false;
    }

    return transaction.status == PaymentCheckoutStatus.succeeded;
  }

  void showCheckoutUnavailable(BuildContext context) {
    if (!context.mounted) return;
    showThemedSnackBar(
      context,
      PaymentMessages.checkoutUnavailable,
      type: FeedbackType.info,
    );
  }
}
