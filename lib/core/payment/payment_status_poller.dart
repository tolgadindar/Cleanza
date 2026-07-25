import '../../models/payment_transaction.dart';
import 'payment_repository.dart';

enum PaymentPollOutcome {
  paidHeld,
  failed,
  fraudReview,
  cancelled,
  refunded,
  timeout,
}

class PaymentStatusPollResult {
  const PaymentStatusPollResult({
    required this.outcome,
    required this.transaction,
  });

  final PaymentPollOutcome outcome;
  final PaymentTransaction transaction;

  bool get isTerminal => outcome != PaymentPollOutcome.timeout;
}

class PaymentStatusPoller {
  PaymentStatusPoller({PaymentRepository? repository})
    : _repository = repository ?? const PaymentRepository();

  final PaymentRepository _repository;

  static const terminalStates = <String>{
    'paid_held',
    'failed',
    'fraud_review',
    'cancelled',
    'refunded',
  };

  static const defaultTimeout = Duration(minutes: 5);
  static const defaultInterval = Duration(seconds: 3);

  Future<PaymentStatusPollResult> pollUntilTerminal({
    required String paymentIntentId,
    Duration timeout = defaultTimeout,
    Duration interval = defaultInterval,
  }) async {
    final deadline = DateTime.now().add(timeout);
    PaymentTransaction? last;

    while (DateTime.now().isBefore(deadline)) {
      last = await _repository.getPaymentStatus(paymentIntentId);
      final outcome = _outcomeForState(last.rawState);
      if (outcome != null) {
        return PaymentStatusPollResult(outcome: outcome, transaction: last);
      }
      await Future<void>.delayed(interval);
    }

    return PaymentStatusPollResult(
      outcome: PaymentPollOutcome.timeout,
      transaction:
          last ??
          PaymentTransaction(
            id: paymentIntentId,
            userId: '',
            customerId: '',
            jobId: '',
            amount: 0,
          ),
    );
  }

  static PaymentPollOutcome? _outcomeForState(String? rawState) {
    switch (rawState?.trim().toLowerCase()) {
      case 'paid_held':
      case 'provider_release_approved':
        return PaymentPollOutcome.paidHeld;
      case 'failed':
        return PaymentPollOutcome.failed;
      case 'fraud_review':
        return PaymentPollOutcome.fraudReview;
      case 'cancelled':
        return PaymentPollOutcome.cancelled;
      case 'refunded':
        return PaymentPollOutcome.refunded;
      default:
        return null;
    }
  }
}
