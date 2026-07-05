import 'payment_status.dart';

/// Provider-neutral checkout transaction placeholder.
class PaymentTransaction {
  const PaymentTransaction({
    required this.jobId,
    required this.amount,
    required this.status,
    this.referenceId,
    this.message,
  });

  final String jobId;
  final double amount;
  final PaymentCheckoutStatus status;
  final String? referenceId;
  final String? message;

  bool get isAvailable => status != PaymentCheckoutStatus.unavailable;
}
