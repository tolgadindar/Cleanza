import '../../models/job_card.dart';
import 'customer_job_lifecycle.dart';
import 'job_status_mapper.dart';

/// How the customer may attempt to stop an active job/request.
enum CustomerCancellationMode {
  /// Immediate cancel via [cancelCustomerJob] callable.
  directCancel,

  /// Creates a review request — work or payment already in progress.
  requestReview,

  /// No cancel path; show support escalation copy only.
  contactSupport,

  /// Terminal or unauthorized — hide cancellation UI.
  hidden,
}

/// Canonical customer cancellation decision for all request types.
class CustomerCancellationDecision {
  const CustomerCancellationDecision({
    required this.mode,
    required this.visible,
    this.primaryLabel = CustomerCancellationPolicy.directCancelLabel,
    this.supportLabel = CustomerCancellationPolicy.contactSupportLabel,
  });

  final CustomerCancellationMode mode;
  final bool visible;
  final String primaryLabel;
  final String supportLabel;

  bool get isDirectCancel => mode == CustomerCancellationMode.directCancel;
  bool get isReviewRequest => mode == CustomerCancellationMode.requestReview;
}

/// Single source of truth for customer cancellation visibility and mode.
class CustomerCancellationPolicy {
  CustomerCancellationPolicy._();

  static const directCancelLabel = 'Talebi İptal Et';
  static const requestReviewLabel = 'İptal Talebi Oluştur';
  static const contactSupportLabel = 'Destekle İletişime Geç';

  static const confirmDialogTitle =
      'Bu iş talebini iptal etmek istediğinize emin misiniz?';
  static const confirmDialogImpact =
      'Gelen teklifler kapatılabilir, atanan usta bilgilendirilebilir ve '
      'ödeme/iade kuralları geçerli olabilir.';
  static const confirmDialogConfirm = 'Talebi İptal Et';
  static const successMessage = 'İş talebiniz iptal edildi.';

  /// Statuses where the customer may cancel immediately (before protected work).
  static const directCancelStatuses = <String>{
    JobStatusValue.draft,
    JobStatusValue.pendingPhoneVerification,
    JobStatusValue.waitingOffers,
    JobStatusValue.offerReceived,
    JobStatusValue.readyForOffers,
    JobStatusValue.offerWaiting,
    JobStatusValue.paymentPending,
    JobStatusValue.offerAccepted,
    JobStatusValue.discoveryRequestOpen,
    JobStatusValue.discoveryRequired,
    JobStatusValue.discoveryPaymentPending,
    JobStatusValue.projectReviewRequired,
    JobStatusValue.waitingDependency,
    JobStatusValue.workplanWaitingCustomerApproval,
    JobStatusValue.workplanWaitingFirstJobApproval,
    JobStatusValue.executionModelSelectionPending,
    JobStatusValue.waitingCustomerPublishApproval,
    JobStatusValue.catalogMappingRequired,
    JobStatusValue.draftWaitingCustomerApproval,
    JobStatusValue.draftWaitingExecutionModel,
    JobStatusValue.workplanRevisionRequested,
    JobStatusValue.discoveryAssignmentPending,
    JobStatusValue.discoveryReportSubmitted,
    JobStatusValue.teamOfferWaiting,
    JobStatusValue.implementationWorkplanActive,
  };

  /// Statuses requiring review instead of immediate cancel.
  static const reviewCancelStatuses = <String>{
    JobStatusValue.discoveryPaidAssigned,
    JobStatusValue.discoveryScheduled,
    JobStatusValue.discoveryOperatorOnTheWay,
    JobStatusValue.discoveryOperatorArrived,
    JobStatusValue.discoveryInProgress,
    JobStatusValue.providerOnTheWay,
    JobStatusValue.providerArrived,
    JobStatusValue.workStarted,
    JobStatusValue.paymentReceived,
  };

  static const corporateCancelRoles = <String>{
    'owner',
    'admin',
    'approver',
    'requester',
  };

  static CustomerCancellationDecision evaluate({
    required JobCard job,
    String? actorUid,
    String? corporateMembershipRole,
  }) {
    final status = JobStatusMapper.normalize(job.firestoreStatus);

    if (CustomerJobLifecycle.isTerminal(status) ||
        JobStatusValue.terminal.contains(status) ||
        status == JobStatusValue.customerCancelRequested) {
      return const CustomerCancellationDecision(
        mode: CustomerCancellationMode.hidden,
        visible: false,
      );
    }

    if (!_actorMayCancel(
      job: job,
      actorUid: actorUid,
      corporateMembershipRole: corporateMembershipRole,
    )) {
      return const CustomerCancellationDecision(
        mode: CustomerCancellationMode.hidden,
        visible: false,
      );
    }

    if (_providerRouteStarted(job)) {
      if (reviewCancelStatuses.contains(status) ||
          status == JobStatusValue.workCompleted ||
          status == JobStatusValue.otpPending) {
        return const CustomerCancellationDecision(
          mode: CustomerCancellationMode.requestReview,
          visible: true,
          primaryLabel: requestReviewLabel,
        );
      }
      return const CustomerCancellationDecision(
        mode: CustomerCancellationMode.contactSupport,
        visible: true,
        primaryLabel: contactSupportLabel,
      );
    }

    if (directCancelStatuses.contains(status)) {
      return const CustomerCancellationDecision(
        mode: CustomerCancellationMode.directCancel,
        visible: true,
        primaryLabel: directCancelLabel,
      );
    }

    if (reviewCancelStatuses.contains(status)) {
      return const CustomerCancellationDecision(
        mode: CustomerCancellationMode.requestReview,
        visible: true,
        primaryLabel: requestReviewLabel,
      );
    }

    // Unknown active status — allow direct cancel for customer-owned pre-work jobs.
    if (!CustomerJobLifecycle.isTerminal(status)) {
      return const CustomerCancellationDecision(
        mode: CustomerCancellationMode.directCancel,
        visible: true,
        primaryLabel: directCancelLabel,
      );
    }

    return const CustomerCancellationDecision(
      mode: CustomerCancellationMode.hidden,
      visible: false,
    );
  }

  static bool canDirectCancel(JobCard job, {String? actorUid}) =>
      evaluate(job: job, actorUid: actorUid).isDirectCancel;

  static bool canRequestReview(JobCard job, {String? actorUid}) =>
      evaluate(job: job, actorUid: actorUid).isReviewRequest;

  static bool isVisible(
    JobCard job, {
    String? actorUid,
    String? corporateMembershipRole,
  }) =>
      evaluate(
        job: job,
        actorUid: actorUid,
        corporateMembershipRole: corporateMembershipRole,
      ).visible;

  static bool _actorMayCancel({
    required JobCard job,
    String? actorUid,
    String? corporateMembershipRole,
  }) {
    final uid = actorUid?.trim() ?? '';
    if (uid.isEmpty) return false;
    if (job.customerId.trim() == uid) return true;
    final orgId = job.organizationId?.trim() ?? '';
    if (orgId.isEmpty) return false;
    final role = corporateMembershipRole?.trim().toLowerCase() ?? '';
    return corporateCancelRoles.contains(role);
  }

  static bool _providerRouteStarted(JobCard job) {
    final raw = JobStatusMapper.normalize(job.firestoreStatus);
    if (raw == JobStatusValue.providerOnTheWay ||
        raw == JobStatusValue.providerArrived ||
        raw == JobStatusValue.workStarted ||
        raw == JobStatusValue.workCompleted ||
        raw == JobStatusValue.otpPending) {
      return true;
    }
    final providerLocation = job.providerLocation;
    if (providerLocation != null && providerLocation.isNotEmpty) return true;
    return false;
  }
}
