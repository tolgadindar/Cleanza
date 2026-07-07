import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/payment/payment_messages.dart';
import '../core/payment/payment_repository.dart';
import '../models/payment_transaction.dart';
import '../utils/feedback_utils.dart';

/// Flutter payment client — all iyzico signing stays on the backend.
class PaymentService {
  PaymentService({PaymentRepository? repository})
      : _repository = repository ?? const PaymentRepository();

  static final PaymentService instance = PaymentService();

  final PaymentRepository _repository;

  Future<PaymentTransaction> createCheckoutSession({
    required String jobId,
    required double amount,
    String? providerId,
    String? offerId,
    String? purpose,
  }) {
    return _repository.createCheckoutSession(
      jobId: jobId,
      amount: amount,
      providerId: providerId,
      offerId: offerId,
      purpose: purpose,
    );
  }

  Future<PaymentTransaction> getPaymentStatus(String paymentId) {
    return _repository.getPaymentStatus(paymentId);
  }

  Future<bool> openPaymentPage(String paymentPageUrl) async {
    final uri = Uri.tryParse(paymentPageUrl.trim());
    if (uri == null || !uri.hasScheme) {
      throw PaymentServiceException(PaymentMessages.checkoutStartFailed);
    }

    final launched = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!launched) {
      throw PaymentServiceException(PaymentMessages.checkoutStartFailed);
    }
    return true;
  }

  Future<bool> tryStartCheckout(
    BuildContext context, {
    required String jobId,
    required double amount,
    String? customerId,
    String? providerId,
    String? offerId,
    String? purpose,
  }) async {
    if (!context.mounted) return false;

    showThemedSnackBar(
      context,
      PaymentMessages.checkoutStarting,
      type: FeedbackType.info,
    );

    try {
      final transaction = await createCheckoutSession(
        jobId: jobId,
        amount: amount,
        providerId: providerId,
        offerId: offerId,
        purpose: purpose,
      );

      if (!context.mounted) return false;

      if (transaction.hasCheckoutUrl) {
        showThemedSnackBar(
          context,
          PaymentMessages.paymentPageOpening,
          type: FeedbackType.info,
        );
        await openPaymentPage(transaction.paymentPageUrl!);
        return true;
      }

      showThemedSnackBar(
        context,
        PaymentMessages.serviceNotConfigured,
        type: FeedbackType.info,
      );
      return false;
    } on PaymentServiceException catch (e, st) {
      debugPrint(
        'IYZICO_SANDBOX_CHECKOUT_FAILED handled exception=${e.message}\n$st',
      );
      if (!context.mounted) return false;
      showThemedSnackBar(
        context,
        e.message,
        type: FeedbackType.warning,
      );
      return false;
    } catch (e, st) {
      debugPrint('IYZICO_SANDBOX_CHECKOUT_FAILED error=$e\n$st');
      if (!context.mounted) return false;
      showThemedSnackBar(
        context,
        PaymentMessages.checkoutStartFailed,
        type: FeedbackType.error,
      );
      return false;
    }
  }

  void showCheckoutUnavailable(BuildContext context) {
    if (!context.mounted) return;
    showThemedSnackBar(
      context,
      PaymentMessages.serviceNotConfigured,
      type: FeedbackType.info,
    );
  }
}
