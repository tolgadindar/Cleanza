import 'package:flutter/foundation.dart';

import '../../models/job_card.dart';
import '../../models/staff_model.dart';
import '../../models/user_model.dart';
import '../marketplace/job_status_mapper.dart';
import '../test_accounts/test_account_constants.dart';

/// Test / localhost mock payment guards — see CLEANZA_CORE_SPEC.md.
class MockPaymentPolicy {
  MockPaymentPolicy._();

  static const activeWorkflowStatuses = {
    JobStatusValue.paymentReceived,
    JobStatusValue.offerAccepted,
    JobStatusValue.providerOnTheWay,
    JobStatusValue.workStarted,
    JobStatusValue.workCompleted,
    JobStatusValue.otpPending,
    JobStatusValue.completed,
    'provider_arrived',
    'before_media_required',
    'in_progress',
    'after_media_required',
    'closed',
  };

  static bool isLocalhostOrDebug() {
    if (kDebugMode) return true;
    if (kIsWeb) {
      final host = Uri.base.host.toLowerCase();
      if (host == 'localhost' || host == '127.0.0.1') return true;
    }
    return false;
  }

  static bool canUseMockPayment({
    UserModel? customer,
    StaffModel? staff,
    JobCard? job,
  }) {
    if (staff != null && staff.isAdminRole && staff.canAccessCrm) return true;
    if (customer == null || job == null) return false;
    return _isSuperTestIsolated(customer: customer, job: job) ||
        _isSandboxProductOrderBuyer(customer: customer, job: job);
  }

  /// Ürün + montaj siparişinde sade test müşterisi (süper test olmayan) yalnız
  /// kendi test siparişini test ödemesiyle ödeyebilir; başka hiçbir işte değil.
  /// Yetkiyi sunucu verir (`markMockPaymentReceived`: işin müşterisi + test
  /// hesabı + ürün siparişinde `isTestData === true`); burası yalnız düğmeyi
  /// gösterir. Bu yol olmadan test ürün siparişi arayüzden ödenemiyordu.
  static bool _isSandboxProductOrderBuyer({
    required UserModel customer,
    required JobCard job,
  }) {
    if (!job.isProductInstallOrder) return false;
    if (job.isTestData != true) return false;
    if (customer.uid != job.customerId) return false;
    if (customer.isTestAccount != true) return false;
    return TestAccountConstants.isMatrixEmail(customer.email);
  }

  static bool _isSuperTestIsolated({
    required UserModel customer,
    required JobCard job,
  }) {
    if (job.isTestData != true) return false;
    final jobRunId = job.testRunId?.trim();
    if (jobRunId == null || jobRunId.isEmpty) return false;
    final userRunId = customer.activeSuperTestRunId?.trim();
    if (customer.isTestAccount != true ||
        customer.isSuperTestAccount != true ||
        customer.isTestData != true ||
        userRunId == null ||
        userRunId.isEmpty ||
        userRunId != jobRunId) {
      return false;
    }
    return TestAccountConstants.isSuperTestEmail(customer.email);
  }

  static bool isAwaitingPayment(JobCard job) {
    final status = JobStatusMapper.normalize(job.firestoreStatus);
    return status == JobStatusValue.paymentPending &&
        (job.paymentStatus == PaymentStatus.pending ||
            job.paymentStatus == PaymentStatus.odemeAlinmadi);
  }

  static bool isPaymentReceived(JobCard job) {
    if (job.paymentStatus == PaymentStatus.mockPaid ||
        job.paymentStatus == PaymentStatus.odemeAlindi ||
        job.paymentStatus == PaymentStatus.isTamamlandi) {
      return true;
    }
    final raw = job.firestoreStatus.trim().toLowerCase();
    return raw == JobStatusValue.paymentReceived || raw == 'paid';
  }

  static bool providerWorkflowUnlocked(JobCard job) {
    if (!isPaymentReceived(job)) return false;
    final status = JobStatusMapper.normalize(job.firestoreStatus);
    return activeWorkflowStatuses.contains(status) ||
        JobStatusValue.postPaymentActive.contains(status);
  }

  static bool providerSensitiveDataUnlocked(JobCard job) {
    return providerWorkflowUnlocked(job);
  }

  static MockPaymentButtonVisibility evaluateMockPaymentButton({
    required JobCard job,
    required UserModel? customer,
    required StaffModel? staff,
    required bool isOwner,
  }) {
    if (!isAwaitingPayment(job)) {
      final status = JobStatusMapper.normalize(job.firestoreStatus);
      if (status != JobStatusValue.paymentPending) {
        return const MockPaymentButtonVisibility.hidden(
          'job_not_payment_pending',
        );
      }
      if (job.paymentStatus != PaymentStatus.pending &&
          job.paymentStatus != PaymentStatus.odemeAlinmadi) {
        return const MockPaymentButtonVisibility.hidden(
          'paymentStatus_not_pending',
        );
      }
      return const MockPaymentButtonVisibility.hidden(
        'job_not_awaiting_payment',
      );
    }

    final acceptedOfferId = job.acceptedOfferId?.trim();
    if (acceptedOfferId == null || acceptedOfferId.isEmpty) {
      return const MockPaymentButtonVisibility.hidden(
        'missing_acceptedOfferId',
      );
    }

    final acceptedProviderId =
        job.acceptedProviderId?.trim() ?? job.providerId?.trim();
    if (acceptedProviderId == null || acceptedProviderId.isEmpty) {
      return const MockPaymentButtonVisibility.hidden(
        'missing_acceptedProviderId',
      );
    }

    if (!isOwner &&
        !(staff != null && staff.isAdminRole && staff.canAccessCrm)) {
      return const MockPaymentButtonVisibility.hidden('user_not_customer');
    }

    if (staff != null && staff.isAdminRole && staff.canAccessCrm) {
      return const MockPaymentButtonVisibility.visible();
    }

    if (customer == null) {
      return const MockPaymentButtonVisibility.hidden('not_test_account');
    }

    if (_isSuperTestIsolated(customer: customer, job: job)) {
      return const MockPaymentButtonVisibility.visible();
    }

    if (_isSandboxProductOrderBuyer(customer: customer, job: job)) {
      return const MockPaymentButtonVisibility.visible();
    }

    return const MockPaymentButtonVisibility.hidden('not_super_test_account');
  }
}

class MockPaymentButtonVisibility {
  const MockPaymentButtonVisibility._(this.visible, this.hiddenReason);

  const MockPaymentButtonVisibility.visible() : this._(true, null);
  const MockPaymentButtonVisibility.hidden(String reason)
    : this._(false, reason);

  final bool visible;
  final String? hiddenReason;
}
