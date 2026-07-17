import '../../core/payment/mock_payment_completion_policy.dart';
import '../../models/job_card.dart';
import 'discovery_flow_constants.dart';
import 'job_status_mapper.dart';

/// Customer-facing actions surfaced on job detail and waiting screens.
enum JobCustomerAction {
  cancelRequest,
  requestCancelReview,
  createComplaint,
  closeJob,
  completeJob,
  confirmOtp,
  viewOffers,
  goToDetail,
}

/// Central rules for which job actions are visible and allowed.
class JobActionPolicy {
  JobActionPolicy._();

  static const cancelLabel = 'İşi Kapat / İptal Et';
  static const requestCancelReviewLabel = 'İptal Talebi Oluştur';
  static const createComplaintLabel = 'Şikayet Oluştur';
  static const closeLabel = 'Kapat';
  static const completeLabel = 'İşi Tamamla';
  static const confirmOtpLabel = 'OTP Onayı Ver';
  static const viewOffersLabel = 'Teklifleri Gör';
  static const goToDetailLabel = 'Detaya Git';

  static const cancelDialogTitle = 'İş iptal edilsin mi?';
  static const cancelDialogBody =
      'Bu işlemden sonra talep kapatılır ve ilgili süreçler durdurulur.';
  static const cancelReasonHint = 'İptal nedeni (zorunlu)';
  static const cancelDialogDismiss = 'Vazgeç';
  static const cancelDialogConfirm = 'Evet, İptal Et';

  static const requestCancelDialogTitle = 'İptal talebi oluşturulsun mu?';
  static const requestCancelDialogBody =
      'Aktif işler doğrudan kapatılmaz. İptal talebiniz incelemeye alınır.';

  static const completedNoCancelBody =
      'Tamamlanan işler iptal edilemez. Sorun varsa şikayet oluşturabilirsiniz.';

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

  static const inProgressBlockedTitle = 'İptal talebi oluşturabilirsiniz';
  static const inProgressBlockedBody =
      'Bu aşamada iş doğrudan iptal edilemez. İptal talebi oluşturarak destek ekibinin incelemesini isteyebilirsiniz.';

  static const lateStagePolicyTitle = 'İptal politikası';
  static const lateStagePolicyBody =
      'Ödeme sonrası veya aktif işlerde iptal talebi oluşturulur; iade incelemesi gerekebilir.';

  static String label(JobCustomerAction action, {JobCard? job}) {
    switch (action) {
      case JobCustomerAction.cancelRequest:
        return job != null ? cancelLabelFor(job) : cancelLabel;
      case JobCustomerAction.requestCancelReview:
        return requestCancelReviewLabel;
      case JobCustomerAction.createComplaint:
        return createComplaintLabel;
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

  static String cancelLabelFor(JobCard job) {
    final status = normalizeStatus(job);
    if (status == JobStatusValue.discoveryRequestOpen ||
        status == JobStatusValue.discoveryRequired) {
      return 'Talebi İptal Et';
    }
    if (status == JobStatusValue.discoveryPaymentPending ||
        status == JobStatusValue.paymentPending) {
      return 'Ödeme Sürecini İptal Et';
    }
    if (status == JobStatusValue.offerReceived ||
        status == JobStatusValue.waitingOffers ||
        status == JobStatusValue.readyForOffers ||
        status == JobStatusValue.offerWaiting) {
      return 'İşi İptal Et';
    }
    if (canCustomerRequestCancelReview(job)) {
      return requestCancelReviewLabel;
    }
    return cancelLabel;
  }

  static String normalizeStatus(JobCard job) =>
      JobStatusMapper.normalize(job.firestoreStatus);

  static String resolveStatus(JobCard job) =>
      JobStatusMapper.resolveStatus(job);

  static bool canCustomerCancel(JobCard job) =>
      JobStatusMapper.canCustomerCancel(job);

  static bool canCustomerRequestCancelReview(JobCard job) =>
      JobStatusMapper.canCustomerRequestCancelReview(job);

  static bool isLateStageBlocked(JobCard job) =>
      canCustomerRequestCancelReview(job);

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
    final status = normalizeStatus(job);
    return status == JobStatusValue.customerCancelled ||
        status == JobStatusValue.customerCancelRequested ||
        status == JobStatusValue.cancelled ||
        status == JobStatusValue.expired;
  }

  static bool canCreateComplaint(JobCard job) {
    final status = normalizeStatus(job);
    return status == JobStatusValue.completed ||
        status == JobStatusValue.projectCompleted;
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
      case JobCustomerAction.requestCancelReview:
        return canCustomerRequestCancelReview(job);
      case JobCustomerAction.createComplaint:
        return canCreateComplaint(job);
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
    return false;
  }

  static bool requiresReason(JobCustomerAction action) {
    return action == JobCustomerAction.cancelRequest ||
        action == JobCustomerAction.requestCancelReview;
  }

  static List<JobCustomerAction> visibleActions(
    JobCard job, {
    bool compact = false,
  }) {
    final status = normalizeStatus(job);
    final actions = <JobCustomerAction>[];

    if (isAwaitingProviderOtp(job)) {
      // Provider drives OTP completion; customer only waits (banner in UI).
    } else if (status == JobStatusValue.completed ||
        status == JobStatusValue.projectCompleted) {
      if (job.paymentStage == PaymentStage.releaseable) {
        actions.add(JobCustomerAction.completeJob);
      }
      if (canCreateComplaint(job)) {
        actions.add(JobCustomerAction.createComplaint);
      }
    } else if (status == JobStatusValue.customerCancelled ||
        status == JobStatusValue.customerCancelRequested ||
        status == JobStatusValue.cancelled ||
        status == JobStatusValue.expired) {
      actions.add(JobCustomerAction.closeJob);
    } else {
      if (canViewOffers(job) && !compact) {
        actions.add(JobCustomerAction.viewOffers);
      }
      if (canCustomerCancel(job)) {
        actions.add(JobCustomerAction.cancelRequest);
      } else if (canCustomerRequestCancelReview(job)) {
        actions.add(JobCustomerAction.requestCancelReview);
      }
    }

    return actions;
  }

  static bool shouldShowLateStagePolicyBanner(JobCard job) {
    return canCustomerRequestCancelReview(job);
  }

  static bool validateTransition(JobCard job, String targetStatus) {
    return JobStatusMapper.canTransition(
      job.firestoreStatus,
      targetStatus,
      job: job,
    );
  }

  static bool isDiscoveryAwaitingOperatorRequests(JobCard job) {
    return job.firestoreStatus ==
        DiscoveryFlowConstants.statusDiscoveryRequestOpen;
  }
}
