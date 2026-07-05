import 'payment_messages.dart';
import 'payment_status.dart';
import 'payment_transaction.dart';

class PaymentCheckoutRequest {
  const PaymentCheckoutRequest({
    required this.jobId,
    required this.amount,
    this.customerId,
    this.providerId,
    this.purpose,
  });

  final String jobId;
  final double amount;
  final String? customerId;
  final String? providerId;
  final String? purpose;
}

/// Data layer placeholder until iyzico backend is wired.
class PaymentRepository {
  const PaymentRepository();

  Future<PaymentTransaction> startCheckout(PaymentCheckoutRequest request) async {
    return PaymentTransaction(
      jobId: request.jobId,
      amount: request.amount,
      status: PaymentCheckoutStatus.unavailable,
      message: PaymentMessages.checkoutUnavailable,
    );
  }
}
