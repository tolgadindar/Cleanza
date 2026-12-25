import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/payment/checkout_identity.dart';
import '../core/payment/payment_messages.dart';
import '../core/payment/payment_repository.dart';
import '../core/payment/payment_status_poller.dart';
import '../models/job_card.dart';
import '../models/payment_transaction.dart';
import '../screens/customer_payment_identity_screen.dart';
import '../utils/feedback_utils.dart';
import 'analytics_service.dart';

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

    // On the web the payment page must replace the current tab: opening a new
    // tab/window after the async checkout call is blocked by iOS Safari and
    // most mobile browsers, so the payment page "never opened" (2026-10-03).
    // iyzico's callback page sends the customer back to cleanza.com.tr.
    final launched = kIsWeb
        ? await launchUrl(uri, webOnlyWindowName: '_self')
        : await launchUrl(uri, mode: LaunchMode.externalApplication);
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
    final funnelPurpose = identity.purpose ?? 'unknown';
    AnalyticsService.instance.logPaymentFunnelStep(
      'checkout_attempted',
      purpose: funnelPurpose,
    );

    // iyzico needs the buyer's name, TC kimlik and billing address. Collect
    // whatever is missing up front (once) instead of failing at the payment step.
    // A product + install order is paid without a TC kimlik.
    final forProductOrder = job.isProductInstallOrder;
    if (!await CustomerPaymentIdentityScreen.ensureComplete(
      context,
      forProductOrder: forProductOrder,
    )) {
      return false;
    }
    if (!context.mounted) return false;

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
        AnalyticsService.instance.logPaymentFunnelStep(
          'checkout_opened',
          purpose: funnelPurpose,
        );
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
      if (e.code == 'CUSTOMER_KYC_REQUIRED') {
        AnalyticsService.instance.logPaymentFunnelStep(
          'checkout_blocked',
          purpose: funnelPurpose,
          reason: 'kyc_required',
        );
        final saved = await Navigator.of(context).push<bool>(
          MaterialPageRoute(
            builder: (_) => CustomerPaymentIdentityScreen(
              forProductOrder: forProductOrder,
            ),
          ),
        );
        if (saved == true && context.mounted) {
          return tryStartCheckout(
            context,
            job: job,
            amount: amount,
            offerId: offerId,
            providerId: providerId,
            purpose: purpose,
          );
        }
        return false;
      }
      AnalyticsService.instance.logPaymentFunnelStep(
        'checkout_failed',
        purpose: funnelPurpose,
        reason: e.code ?? 'unknown',
      );
      showThemedSnackBar(context, e.message, type: FeedbackType.warning);
      return false;
    } catch (e, st) {
      debugPrint('IYZICO_SANDBOX_CHECKOUT_FAILED error=$e\n$st');
      if (!context.mounted) return false;
      AnalyticsService.instance.logPaymentFunnelStep(
        'checkout_failed',
        purpose: funnelPurpose,
        reason: 'unexpected_error',
      );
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
    AnalyticsService.instance.logPaymentFunnelStep(
      'checkout_resolved',
      purpose: identity.purpose ?? 'unknown',
      reason: pollResult.outcome.name,
    );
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
