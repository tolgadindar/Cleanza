import '../../models/job_card.dart';
import '../payment/mock_payment_policy.dart';
import '../teams/customer_team_offer_query.dart';
import 'customer_active_flow.dart';
import 'customer_job_matcher.dart';
import 'job_status_mapper.dart';

/// One open job as the customer sees it. The work packages of a project are
/// folded into the project, so a project counts as one job.
class CustomerOpenJob {
  const CustomerOpenJob({required this.job, this.waitingJob});

  /// The job (or parent project) that opens when the customer taps it.
  final JobCard job;

  /// The job or work package that waits for the customer, if any.
  final JobCard? waitingJob;

  bool get needsAction => waitingJob != null;

  String get statusLine => CustomerOpenJobs.statusLine(waitingJob ?? job);

  String get buttonLabel => waitingJob == null
      ? 'İşimi Aç'
      : CustomerOpenJobs.actionLabel(waitingJob!);
}

/// The single answer to "where is my open job?": the home card, the İşlerim
/// tab and its badge all read this list.
class CustomerOpenJobs {
  CustomerOpenJobs._();

  static const _waitingForCustomer = {
    JobStatusValue.offerReceived,
    JobStatusValue.discoveryPaymentPending,
    JobStatusValue.discoveryReportSubmitted,
    JobStatusValue.workplanWaitingCustomerApproval,
    JobStatusValue.workplanWaitingFirstJobApproval,
    JobStatusValue.executionModelSelectionPending,
    JobStatusValue.teamOfferAcceptedPaymentPending,
    JobStatusValue.draftWaitingCustomerApproval,
    JobStatusValue.draftWaitingExecutionModel,
    JobStatusValue.waitingCustomerPublishApproval,
    JobStatusValue.workCompleted,
    JobStatusValue.correctionResubmitted,
    JobStatusValue.otpPending,
  };

  /// Open jobs, those waiting for the customer first, then newest first.
  /// [activeJobId] is the server's pointer: that job stays listed even when it
  /// is older than the listing window.
  static List<CustomerOpenJob> from(
    List<JobCard> jobs, {
    String? activeJobId,
    DateTime? now,
  }) {
    final open = [
      for (final job in jobs)
        if (CustomerJobMatcher.isActiveJob(job, now: now) ||
            (job.id == activeJobId &&
                !JobStatusMapper.isTerminal(job.firestoreStatus, job: job)))
          job,
    ]..sort((a, b) => b.createdAt.compareTo(a.createdAt));
    final openIds = {for (final job in open) job.id};
    String? openParentOf(JobCard job) {
      final parent = job.parentDiscoveryJobId?.trim();
      return parent != null && parent != job.id && openIds.contains(parent)
          ? parent
          : null;
    }

    final result = <CustomerOpenJob>[];
    for (final job in open) {
      if (openParentOf(job) != null) continue;
      final waiting = [
        job,
        ...open.where((child) => openParentOf(child) == job.id),
      ].where(needsAction);
      result.add(
        CustomerOpenJob(
          job: job,
          waitingJob: waiting.isEmpty ? null : waiting.first,
        ),
      );
    }
    return [
      ...result.where((o) => o.needsAction),
      ...result.where((o) => !o.needsAction),
    ];
  }

  static bool needsAction(JobCard job) {
    if (MockPaymentPolicy.isAwaitingPayment(job)) return true;
    final status = JobStatusMapper.resolveStatus(job);
    if (_waitingForCustomer.contains(status)) return true;
    if (_hasOffers(job, status)) return true;
    return job.customerActionRequired && isProject(job);
  }

  /// Site visits, projects made of work packages and team jobs. Their next
  /// step is worked out by the active-flow screen, not by the job detail.
  static bool isProject(JobCard job) =>
      job.requiresDiscovery ||
      job.discoveryRequired ||
      job.discoveryReport != null ||
      (job.parentDiscoveryJobId?.trim().isNotEmpty ?? false) ||
      CustomerTeamOfferQuery.isTeamExecutionProject(job);

  static bool _hasOffers(JobCard job, String status) =>
      job.offerCount > 0 && JobStatusValue.openForOffers.contains(status);

  static String statusLine(JobCard job) {
    final status = JobStatusMapper.resolveStatus(job);
    if (job.isFixedPriceOrder && JobStatusValue.openForOffers.contains(status)) {
      return JobStatusMapper.turkishLabelForJob(job);
    }
    if (_hasOffers(job, status)) return '${job.offerCount} teklif geldi';
    switch (status) {
      case JobStatusValue.workCompleted:
      case JobStatusValue.correctionResubmitted:
        return 'Usta işi bitirdi, onayınızı bekliyor';
      case JobStatusValue.otpPending:
        return 'Ustanıza SMS’teki kodu söyleyin';
    }
    // Ustas never see a managed job, so "waiting for offers" would be untrue.
    if (job.cleanzaManaged && JobStatusValue.openForOffers.contains(status)) {
      return 'Cleanza ekibi sizin için usta ayarlıyor';
    }
    return JobStatusMapper.turkishLabelForJob(job);
  }

  static String actionLabel(JobCard job) {
    final status = JobStatusMapper.resolveStatus(job);
    if (status == JobStatusValue.otpPending) return 'İşimi Aç';
    if (_hasOffers(job, status)) {
      return job.isFixedPriceOrder ? 'İncele ve Öde' : 'Teklifleri Gör';
    }
    return CustomerActiveFlow.primaryActionLabel(job);
  }
}
