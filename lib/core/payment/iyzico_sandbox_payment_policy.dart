import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../test_accounts/test_account_constants.dart';
import 'mock_payment_policy.dart';

/// Controls visibility and environment of the iyzico checkout action.
class IyzicoSandboxPaymentPolicy {
  IyzicoSandboxPaymentPolicy._();

  static IyzicoSandboxButtonVisibility evaluateSandboxCheckoutButton({
    required JobCard job,
    required UserModel? customer,
    required bool isOwner,
  }) {
    if (!MockPaymentPolicy.isAwaitingPayment(job)) {
      return const IyzicoSandboxButtonVisibility.hidden(
        'job_not_awaiting_payment',
      );
    }

    if (!isOwner) {
      return const IyzicoSandboxButtonVisibility.hidden('user_not_customer');
    }

    if (customer == null) {
      return const IyzicoSandboxButtonVisibility.hidden('auth_required');
    }

    final offerId = job.acceptedOfferId?.trim();
    if (offerId == null || offerId.isEmpty) {
      return const IyzicoSandboxButtonVisibility.hidden(
        'missing_acceptedOfferId',
      );
    }

    if (job.isTestData != true) {
      return const IyzicoSandboxButtonVisibility.hidden('not_sandbox_job');
    }

    final jobRunId = job.testRunId?.trim();
    if (jobRunId == null || jobRunId.isEmpty) {
      return const IyzicoSandboxButtonVisibility.hidden('missing_testRunId');
    }

    final userRunId = customer.activeSuperTestRunId?.trim();
    if (customer.isTestAccount != true ||
        customer.isSuperTestAccount != true ||
        customer.isTestData != true ||
        userRunId == null ||
        userRunId.isEmpty ||
        userRunId != jobRunId) {
      return const IyzicoSandboxButtonVisibility.hidden(
        'sandbox_isolation_mismatch',
      );
    }

    if (TestAccountConstants.isSuperTestEmail(customer.email)) {
      return const IyzicoSandboxButtonVisibility.visible();
    }

    return const IyzicoSandboxButtonVisibility.hidden('not_super_test_account');
  }

  static IyzicoSandboxButtonVisibility evaluateCheckoutButton({
    required JobCard job,
    required UserModel? customer,
    required bool isOwner,
  }) {
    if (job.isTestData == true) {
      return evaluateSandboxCheckoutButton(
        job: job,
        customer: customer,
        isOwner: isOwner,
      );
    }
    if (!MockPaymentPolicy.isAwaitingPayment(job)) {
      return const IyzicoSandboxButtonVisibility.hidden(
        'job_not_awaiting_payment',
      );
    }
    if (!isOwner) {
      return const IyzicoSandboxButtonVisibility.hidden('user_not_customer');
    }
    if (customer == null) {
      return const IyzicoSandboxButtonVisibility.hidden('auth_required');
    }
    final offerId = job.acceptedOfferId?.trim();
    if (offerId == null || offerId.isEmpty) {
      return const IyzicoSandboxButtonVisibility.hidden(
        'missing_acceptedOfferId',
      );
    }
    if (customer.isTestAccount == true ||
        customer.isSuperTestAccount == true ||
        customer.isTestData == true) {
      return const IyzicoSandboxButtonVisibility.hidden(
        'production_isolation_mismatch',
      );
    }
    return const IyzicoSandboxButtonVisibility.visible(environment: 'live');
  }
}

class IyzicoSandboxButtonVisibility {
  const IyzicoSandboxButtonVisibility._(
    this.visible,
    this.hiddenReason,
    this.environment,
  );

  const IyzicoSandboxButtonVisibility.visible({this.environment = 'sandbox'})
    : visible = true,
      hiddenReason = null;
  const IyzicoSandboxButtonVisibility.hidden(String reason)
    : this._(false, reason, null);

  final bool visible;
  final String? hiddenReason;
  final String? environment;
}
