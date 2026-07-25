import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/payment/checkout_identity.dart';
import '../core/payment/payment_messages.dart';
import '../core/payment/payment_repository.dart';
import '../core/payment/payment_status_poller.dart';
import '../models/job_card.dart';
import '../models/payment_transaction.dart';
import '../utils/feedback_utils.dart';

/// Flutter payment client — all iyzico signing stays on the backend.
class PaymentService {
  PaymentService({PaymentRepository? repository, PaymentStatusPoller? poller})
    : _repository = repository ?? const PaymentRepository(),
      _poller = poller ?? PaymentStatusPoller();

  static final PaymentService instance = PaymentService();

  final PaymentRepository _repository;
  final PaymentStatusPoller _poller;

  Future<PaymentTransaction> createCheckoutSession({
    required String jobId,
    required String offerId,
    required double amount,
    String? providerId,
    String? purpose,
  }) {
    return _repository.createCheckoutSession(
      jobId: jobId,
      offerId: offerId,
      amount: amount,
      providerId: providerId,
      purpose: purpose,
    );
  }

  Future<PaymentTransaction> getPaymentStatus(String paymentId) {
    return _repository.getPaymentStatus(paymentId);
  }

  Future<PaymentStatusPollResult> pollPaymentStatus(
    String paymentIntentId, {
    Duration timeout = PaymentStatusPoller.defaultTimeout,
    Duration interval = PaymentStatusPoller.defaultInterval,
  }) {
    return _poller.pollUntilTerminal(
      paymentIntentId: paymentIntentId,
      timeout: timeout,
      interval: interval,
    );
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
    required JobCard job,
    required double amount,
    String? offerId,
    String? providerId,
    String? purpose,
  }) async {
    if (!context.mounted) return false;

    final identity = CheckoutIdentityResolver.resolve(
      job: job,
      offerId: offerId,
      providerId: providerId,
      purpose: purpose,
    );

    showThemedSnackBar(
      context,
      PaymentMessages.checkoutStarting,
      type: FeedbackType.info,
    );

    try {
      final transaction = await createCheckoutSession(
        jobId: identity.jobId,
        offerId: identity.offerId,
        amount: amount,
        providerId: identity.providerId,
        purpose: identity.purpose,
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
      showThemedSnackBar(context, e.message, type: FeedbackType.warning);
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

  Future<PaymentPollOutcome?> tryStartCheckoutAndPoll(
    BuildContext context, {
    required JobCard job,
    required double amount,
    String? offerId,
    String? providerId,
    String? purpose,
  }) async {
    final started = await tryStartCheckout(
      context,
      job: job,
      amount: amount,
      offerId: offerId,
      providerId: providerId,
      purpose: purpose,
    );
    if (!started || !context.mounted) return null;

    final identity = CheckoutIdentityResolver.resolve(
      job: job,
      offerId: offerId,
      providerId: providerId,
      purpose: purpose,
    );
    final paymentIntentId = 'iyz_${identity.jobId}_${identity.offerId}';

    if (!context.mounted) return null;
    showThemedSnackBar(
      context,
      PaymentMessages.paymentVerifying,
      type: FeedbackType.info,
    );

    final pollResult = await pollPaymentStatus(paymentIntentId);
    if (!context.mounted) return pollResult.outcome;

    switch (pollResult.outcome) {
      case PaymentPollOutcome.paidHeld:
        showThemedSnackBar(
          context,
          PaymentMessages.paymentHeld,
          type: FeedbackType.success,
        );
      case PaymentPollOutcome.fraudReview:
        showThemedSnackBar(
          context,
          PaymentMessages.paymentFraudReview,
          type: FeedbackType.warning,
        );
      case PaymentPollOutcome.failed:
        showThemedSnackBar(
          context,
          PaymentMessages.checkoutFailed,
          type: FeedbackType.error,
        );
      case PaymentPollOutcome.cancelled:
        showThemedSnackBar(
          context,
          PaymentMessages.cancelled,
          type: FeedbackType.warning,
        );
      case PaymentPollOutcome.refunded:
        showThemedSnackBar(
          context,
          PaymentMessages.cancelled,
          type: FeedbackType.warning,
        );
      case PaymentPollOutcome.timeout:
        showThemedSnackBar(
          context,
          PaymentMessages.paymentPollingTimeout,
          type: FeedbackType.warning,
        );
    }
    return pollResult.outcome;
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
