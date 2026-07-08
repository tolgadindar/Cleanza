import '../../core/payment/mock_payment_completion_policy.dart';
import '../../models/job_card.dart';
import 'job_status_mapper.dart';

/// Customer-facing actions surfaced on job detail and waiting screens.
enum JobCustomerAction {
  cancelRequest,
  closeJob,
  completeJob,
  confirmOtp,
  viewOffers,
  goToDetail,
}

/// Central rules for which job actions are visible and allowed.
class JobActionPolicy {
  JobActionPolicy._();

  static const cancelLabel = 'Talebi İptal Et';
  static const closeLabel = 'İşi Kapat';
  static const completeLabel = 'İşi Tamamla';
  static const confirmOtpLabel = 'OTP Onayı Ver';
  static const viewOffersLabel = 'Teklifleri Gör';
  static const goToDetailLabel = 'Detaya Git';

  static const cancelDialogTitle = 'Talep iptal edilsin mi?';
  static const cancelDialogBody =
      'Bu işlemden sonra bu talebe teklif verilemez.';
  static const cancelDialogDismiss = 'Vazgeç';
  static const cancelDialogConfirm = 'Evet, İptal Et';

  static const otpDialogTitle = 'OTP onayı verilsin mi?';
  static const otpDialogBody =
      'Ustanın işi tamamladığını onaylıyorsunuz. Onay sonrası iş kapanır.';
  static const otpDialogConfirm = 'Evet, Onayla';

  static const completeDialogTitle = 'İş tamamlansın mı?';
  static const completeDialogBody =
      'İşi tamamladığınızda süreç kapanır ve geçmişe taşınır.';
  static const completeDialogConfirm = 'Evet, Tamamla';

  static const awaitingProviderOtpTitle = 'Onay kodu bekleniyor';
  static const awaitingProviderOtpBody =
      'Usta işi tamamladı. Onay kodu bekleniyor.';

  static const inProgressBlockedTitle = 'Bu aşamada iptal edilemez';
  static const inProgressBlockedBody =
      'Usta yola çıktıktan veya işe başladıktan sonra talep sessizce iptal edilemez. '
      'Destek ekibiyle iletişime geçerek itiraz veya iptal talebi oluşturabilirsiniz.';

  static const lateStagePolicyTitle = 'İptal politikası';
  static const lateStagePolicyBody =
      'Usta yola çıktıysa veya iş devam ediyorsa talep doğrudan iptal edilemez. '
      'Acil durumlarda destek hattından yardım alabilirsiniz.';

  static String label(JobCustomerAction action) {
    switch (action) {
      case JobCustomerAction.cancelRequest:
        return cancelLabel;
      case JobCustomerAction.closeJob:
        return closeLabel;
      case JobCustomerAction.completeJob:
        return completeLabel;
      case JobCustomerAction.confirmOtp:
        return confirmOtpLabel;
      case JobCustomerAction.viewOffers:
        return viewOffersLabel;
      case JobCustomerAction.goToDetail:
        return goToDetailLabel;
    }
  }

  static String resolveStatus(JobCard job) => JobStatusMapper.resolveStatus(job);

  static bool canCustomerCancel(JobCard job) => JobStatusMapper.canCustomerCancel(job);

  static bool isLateStageBlocked(JobCard job) {
    final status = resolveStatus(job);
    return JobStatusValue.customerNotCancellable.contains(status);
  }

  /// OTP is now entered by the provider (code received from the customer).
  /// The customer no longer confirms OTP; they wait during [otpPending].
  static bool isAwaitingProviderOtp(JobCard job) {
    final status = resolveStatus(job);
    return status == JobStatusValue.otpPending ||
        status == JobStatusValue.workCompleted;
  }

  static bool canCompleteJob(JobCard job) {
    if (MockPaymentCompletionPolicy.isMockPaymentJob(job) &&
        MockPaymentCompletionPolicy.isAlreadyMockReleased(job)) {
      return false;
    }
    final status = resolveStatus(job);
    return status == JobStatusValue.completed &&
        job.paymentStage == PaymentStage.releaseable;
  }

  static bool canCloseJob(JobCard job) {
    final status = resolveStatus(job);
    return JobStatusValue.terminal.contains(status) || status == JobStatusValue.cancelled;
  }

  static bool canViewOffers(JobCard job) {
    final status = resolveStatus(job);
    return JobStatusValue.openForOffers.contains(status) ||
        status == JobStatusValue.offerReceived;
  }

  static bool canPerform(JobCard job, JobCustomerAction action) {
    switch (action) {
      case JobCustomerAction.cancelRequest:
        return canCustomerCancel(job);
      case JobCustomerAction.closeJob:
        return canCloseJob(job);
      case JobCustomerAction.completeJob:
        return canCompleteJob(job);
      case JobCustomerAction.confirmOtp:
        return false;
      case JobCustomerAction.viewOffers:
        return canViewOffers(job);
      case JobCustomerAction.goToDetail:
        return true;
    }
  }

  static bool requiresPolicyDialog(JobCard job, JobCustomerAction action) {
    if (action != JobCustomerAction.cancelRequest) return false;
    return isLateStageBlocked(job);
  }

  static List<JobCustomerAction> visibleActions(JobCard job, {bool compact = false}) {
    final status = resolveStatus(job);
    final actions = <JobCustomerAction>[];

    if (isAwaitingProviderOtp(job)) {
      // Provider drives OTP completion; customer only waits (banner in UI).
    } else if (status == JobStatusValue.completed) {
      if (job.paymentStage == PaymentStage.releaseable) {
        actions.add(JobCustomerAction.completeJob);
      }
      actions.add(JobCustomerAction.closeJob);
    } else if (status == JobStatusValue.cancelled || status == JobStatusValue.expired) {
      actions.add(JobCustomerAction.closeJob);
    } else {
      if (canViewOffers(job) && !compact) {
        actions.add(JobCustomerAction.viewOffers);
      }
      if (canCustomerCancel(job)) {
        actions.add(JobCustomerAction.cancelRequest);
      }
      if (isLateStageBlocked(job)) {
        // No cancel button; policy banner shown separately.
      }
    }

    return actions;
  }

  static bool shouldShowLateStagePolicyBanner(JobCard job) {
    return isLateStageBlocked(job);
  }

  static bool validateTransition(JobCard job, String targetStatus) {
    return JobStatusMapper.canTransition(job.firestoreStatus, targetStatus, job: job);
  }
}
