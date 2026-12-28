import '../../core/payment/mock_payment_completion_policy.dart';
import '../../models/job_card.dart';
import '../orchestration/current_action_resolver.dart';
import '../orchestration/current_action_result.dart';
import 'customer_cancellation_policy.dart';
import 'discovery_flow_constants.dart';
import 'job_status_mapper.dart';

/// Customer-facing **secondary** utilities (cancel / complaint / close).
///
/// Primary business CTAs are owned exclusively by [CurrentActionResolver].
/// This policy must not independently select the current primary action.
enum JobCustomerAction {
  cancelRequest,
  requestCancelReview,
  createComplaint,
  closeJob,

  /// Compatibility only — primary path is [CurrentActionResolver].
  completeJob,

  /// Compatibility only — primary path is [CurrentActionResolver].
  confirmOtp,

  /// Compatibility only — primary path is [CurrentActionResolver].
  viewOffers,
  goToDetail,
}

/// Compatibility adapter for secondary customer utilities.
///
/// Primary workflow authority: [CurrentActionResolver] via [primaryDirective].
class JobActionPolicy {
  JobActionPolicy._();

  static const cancelLabel = 'İşi Kapat / İptal Et';
  static const requestCancelReviewLabel = 'İptal Talebi Oluştur';
  static const createComplaintLabel = 'Şikayet Oluştur';
  static const closeLabel = 'İş Geçmişine Dön';
  static const cancelJobLabel = 'Talebi İptal Et';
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

  static const awaitingProviderOtpTitle = 'Kodu ustanıza söyleyin';
  static const awaitingProviderOtpBody =
      'Telefonunuza SMS ile 6 haneli bir kod geldi. İşten memnunsanız kodu '
      'ustanıza söyleyin; usta girince iş kapanır.';

  static const inProgressBlockedTitle = 'İptal talebi oluşturabilirsiniz';
  static const inProgressBlockedBody =
      'Bu aşamada iş doğrudan iptal edilemez. İptal talebi oluşturarak destek ekibinin incelemesini isteyebilirsiniz.';

  static const lateStagePolicyTitle = 'İptal politikası';
  static const lateStagePolicyBody =
      'Ödeme sonrası veya aktif işlerde iptal talebi oluşturulur; iade incelemesi gerekebilir.';

  /// Canonical primary directive — never invent a parallel primary here.
  static CurrentActionResult primaryDirective(
    JobCard job, {
    String actorKey = 'supertest:customer',
    String workspace = 'customer',
    String? authenticatedUid,
    bool legalSatisfied = true,
  }) {
    return CurrentActionResolver.fromJob(
      job,
      base: CurrentActionResolveContext(
        actorKey: actorKey,
        workspace: workspace,
        authenticatedUid: authenticatedUid ?? job.customerId,
        subjectType: 'job',
        subjectId: job.id,
        legalSatisfied: legalSatisfied,
        isTestData: job.isTestData == true,
        testRunId: job.testRunId,
      ),
    );
  }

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

  static String cancelLabelFor(JobCard job, {String? actorUid}) {
    final decision = CustomerCancellationPolicy.evaluate(
      job: job,
      actorUid: actorUid,
    );
    if (decision.visible) return decision.primaryLabel;
    return cancelJobLabel;
  }

  static String normalizeStatus(JobCard job) =>
      JobStatusMapper.normalize(job.firestoreStatus);

  static String resolveStatus(JobCard job) =>
      JobStatusMapper.resolveStatus(job);

  static bool canCustomerCancel(JobCard job, {String? actorUid}) =>
      CustomerCancellationPolicy.canDirectCancel(job, actorUid: actorUid);

  static bool canCustomerRequestCancelReview(JobCard job, {String? actorUid}) =>
      CustomerCancellationPolicy.canRequestReview(job, actorUid: actorUid);

  static bool isLateStageBlocked(JobCard job, {String? actorUid}) =>
      canCustomerRequestCancelReview(job, actorUid: actorUid);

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

  /// Offers visibility is informational; primary CTA comes from the resolver.
  static bool canViewOffers(JobCard job) {
    final primary = primaryDirective(job);
    return primary.currentPrimaryActionKey == CurrentActionKeys.reviewOffers ||
        JobStatusValue.openForOffers.contains(resolveStatus(job)) ||
        resolveStatus(job) == JobStatusValue.offerReceived;
  }

  static bool canPerform(
    JobCard job,
    JobCustomerAction action, {
    String? actorUid,
  }) {
    switch (action) {
      case JobCustomerAction.cancelRequest:
        return canCustomerCancel(job, actorUid: actorUid);
      case JobCustomerAction.requestCancelReview:
        return canCustomerRequestCancelReview(job, actorUid: actorUid);
      case JobCustomerAction.createComplaint:
        return canCreateComplaint(job);
      case JobCustomerAction.closeJob:
        return canCloseJob(job);
      case JobCustomerAction.completeJob:
      case JobCustomerAction.confirmOtp:
      case JobCustomerAction.viewOffers:
        // Primary path owned by resolver — adapters must not auto-enable.
        return false;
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
    String? actorUid,
  }) {
    final status = normalizeStatus(job);
    final actions = <JobCustomerAction>[];

    if (isAwaitingProviderOtp(job)) {
      // Provider drives OTP; customer waits (banner). Primary via resolver.
      // Ama shouldShowLateStagePolicyBanner (aynı canCustomerRequestCancelReview
      // kontrolü) bu durumda da true dönebiliyor — banner "İptal talebi
      // oluşturabilirsiniz" diyor ama düğme hiç yoktu, çıkmaz sokaktı
      // (2026-10-07, canlı iş ile doğrulandı). Banner'ın vaat ettiği eylemi
      // burada da ekle.
      if (canCustomerRequestCancelReview(job, actorUid: actorUid)) {
        actions.add(JobCustomerAction.requestCancelReview);
      }
    } else if (status == JobStatusValue.completed ||
        status == JobStatusValue.projectCompleted) {
      if (canCreateComplaint(job)) {
        actions.add(JobCustomerAction.createComplaint);
      }
    } else if (status == JobStatusValue.customerCancelled ||
        status == JobStatusValue.customerCancelRequested ||
        status == JobStatusValue.cancelled ||
        status == JobStatusValue.expired) {
      actions.add(JobCustomerAction.closeJob);
    } else {
      if (canCustomerCancel(job, actorUid: actorUid)) {
        actions.add(JobCustomerAction.cancelRequest);
      } else if (canCustomerRequestCancelReview(job, actorUid: actorUid)) {
        actions.add(JobCustomerAction.requestCancelReview);
      }
    }

    return actions;
  }

  static bool shouldShowLateStagePolicyBanner(JobCard job, {String? actorUid}) {
    return canCustomerRequestCancelReview(job, actorUid: actorUid);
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
