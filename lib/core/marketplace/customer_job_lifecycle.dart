import 'job_status_mapper.dart';

/// Canonical customer job lifecycle groups for active vs terminal classification.
class CustomerJobLifecycle {
  CustomerJobLifecycle._();

  static const activeStatuses = <String>{
    JobStatusValue.draft,
    JobStatusValue.pendingPhoneVerification,
    JobStatusValue.waitingOffers,
    JobStatusValue.offerReceived,
    JobStatusValue.readyForOffers,
    JobStatusValue.offerWaiting,
    JobStatusValue.paymentPending,
    JobStatusValue.paymentReceived,
    JobStatusValue.offerAccepted,
    JobStatusValue.providerOnTheWay,
    JobStatusValue.providerArrived,
    JobStatusValue.workStarted,
    JobStatusValue.workCompleted,
    JobStatusValue.correctionRequired,
    JobStatusValue.correctionResubmitted,
    JobStatusValue.otpPending,
    JobStatusValue.discoveryRequired,
    JobStatusValue.projectReviewRequired,
    JobStatusValue.discoveryRequestOpen,
    JobStatusValue.discoveryPaymentPending,
    JobStatusValue.discoveryPaidAssigned,
    JobStatusValue.discoveryOperatorOnTheWay,
    JobStatusValue.discoveryOperatorArrived,
    JobStatusValue.discoveryAssignmentPending,
    JobStatusValue.discoveryScheduled,
    JobStatusValue.discoveryInProgress,
    JobStatusValue.discoveryReportSubmitted,
    JobStatusValue.discoveryReportApproved,
    JobStatusValue.waitingDependency,
    JobStatusValue.implementationWorkplanActive,
    JobStatusValue.workplanWaitingCustomerApproval,
    JobStatusValue.workplanWaitingFirstJobApproval,
    JobStatusValue.executionModelSelectionPending,
    JobStatusValue.teamOfferWaiting,
    JobStatusValue.teamOfferAcceptedPaymentPending,
    JobStatusValue.workplanRevisionRequested,
    JobStatusValue.draftWaitingCustomerApproval,
    JobStatusValue.draftWaitingExecutionModel,
    JobStatusValue.waitingCustomerPublishApproval,
    JobStatusValue.catalogMappingRequired,
    'open',
    'scheduled',
    'completion_pending',
    'in_progress',
    'inprogress',
    'provider_selected',
  };

  static const terminalStatuses = <String>{
    JobStatusValue.completed,
    JobStatusValue.cancelled,
    JobStatusValue.customerCancelled,
    JobStatusValue.customerCancelRequested,
    JobStatusValue.expired,
    JobStatusValue.discoveryCancelled,
    JobStatusValue.convertedToNormalJobs,
    JobStatusValue.projectCompleted,
    JobStatusValue.disputed,
    'canceled',
    'closed',
    'rejected',
    'provider_cancelled',
    'refunded',
    'dispute_resolved',
    'job_closed',
    'finalized',
    'archived',
  };

  static String normalize(String? raw) {
    final value = raw?.trim().toLowerCase() ?? '';
    if (value.isEmpty) return JobStatusValue.waitingOffers;
    switch (value) {
      case 'canceled':
        return JobStatusValue.cancelled;
      case 'closed':
      case 'job_closed':
      case 'finalized':
      case 'archived':
        return 'closed';
      case 'rejected':
        return 'rejected';
      case 'provider_cancelled':
        return 'provider_cancelled';
      default:
        return JobStatusMapper.normalize(raw);
    }
  }

  static bool isTerminal(String? raw) {
    final status = normalize(raw);
    return terminalStatuses.contains(status) ||
        JobStatusValue.terminal.contains(status);
  }

  static bool isActive(String? raw) {
    if (isTerminal(raw)) return false;
    final status = normalize(raw);
    return activeStatuses.contains(status);
  }

  static bool isCancelled(String? raw) {
    final status = normalize(raw);
    return status == JobStatusValue.cancelled ||
        status == JobStatusValue.customerCancelled ||
        status == 'provider_cancelled';
  }
}
