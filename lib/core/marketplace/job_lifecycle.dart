import '../../models/job_card.dart';
import '../orchestration/current_action_resolver.dart';
import '../orchestration/current_action_result.dart';
import 'job_status_mapper.dart';

/// Firestore `status` field constants. Prefer [JobStatusValue] for new code.
class JobLifecycleStatus {
  JobLifecycleStatus._();

  static const draft = JobStatusValue.draft;
  static const waitingOffers = JobStatusValue.waitingOffers;
  static const offerReceived = JobStatusValue.offerReceived;
  static const paymentPending = JobStatusValue.paymentPending;
  static const offerAccepted = JobStatusValue.offerAccepted;
  static const providerOnTheWay = JobStatusValue.providerOnTheWay;
  static const workStarted = JobStatusValue.workStarted;
  static const workCompleted = JobStatusValue.workCompleted;
  static const otpPending = JobStatusValue.otpPending;
  static const completed = JobStatusValue.completed;
  static const cancelled = JobStatusValue.cancelled;
  static const expired = JobStatusValue.expired;
  static const disputed = JobStatusValue.disputed;

  static const offerSubmitted = 'offer_submitted';
  static const workCompletedWaitingOtp = 'work_completed_waiting_otp';
  static const otpConfirmed = 'otp_confirmed';
  static const legacyOpen = 'open';
  static const legacyPending = 'pending';
  static const legacyActive = 'active';
  static const legacyInProgress = 'inProgress';
  static const legacyWaitingProvider = 'waiting_provider';

  static const openForOffers = JobStatusValue.openForOffers;
  static const activeStates = JobStatusValue.postPaymentActive;
  static const terminalStates = JobStatusValue.terminal;
}

class JobLifecycle {
  JobLifecycle._();

  static const addressUnlockedMessage =
      'Tam adres teklifiniz müşteri tarafından kabul edilirse paylaşılır.';

  static List<String> get customerTimelineSteps =>
      JobStatusMapper.customerTimelineSteps;

  static String normalize(String? raw) => JobStatusMapper.normalize(raw);

  static String turkishLabel(String? raw, {JobCard? job}) =>
      JobStatusMapper.turkishLabel(raw, job: job);

  static String customerTimelineLabel(String stepStatus) =>
      JobStatusMapper.customerTimelineLabel(stepStatus);

  static bool isOpenForOffers(String? status) =>
      JobStatusMapper.isOpenForOffers(status);

  static bool isAcceptedOrLater(String? status) =>
      JobStatusMapper.isAcceptedOrLater(status);

  static bool canTransition(String? from, String to, {JobCard? job}) =>
      JobStatusMapper.canTransition(from, to, job: job);

  static String? providerActionTargetStatus(
    String? currentStatus, {
    JobCard? job,
  }) => JobStatusMapper.providerActionTargetStatus(currentStatus, job: job);

  /// Provider primary CTA label — delegates to [CurrentActionResolver].
  static String? providerActionButtonLabel(
    String? currentStatus, {
    JobCard? job,
    String? viewerUid,
  }) {
    if (job != null) {
      final directive = providerPrimaryDirective(
        job,
        viewerUid: viewerUid ?? job.acceptedProviderId,
      );
      if (!directive.isExecutable) return null;
      return directive.labelTr;
    }
    return JobStatusMapper.providerActionButtonLabel(currentStatus, job: job);
  }

  static CurrentActionResult providerPrimaryDirective(
    JobCard job, {
    String? viewerUid,
    bool assignmentActive = true,
    bool hasBeforeEvidence = false,
    bool hasAfterEvidence = false,
  }) {
    final uid = viewerUid ?? job.acceptedProviderId;
    final assigned =
        uid != null &&
        uid.isNotEmpty &&
        (job.acceptedProviderId == null || job.acceptedProviderId == uid);
    return CurrentActionResolver.fromJob(
      job,
      base: CurrentActionResolveContext(
        actorKey: 'supertest:provider',
        workspace: 'provider',
        authenticatedUid: uid,
        subjectType: 'job',
        subjectId: job.id,
        assignmentActive: assignmentActive && assigned,
        hasBeforeEvidence: hasBeforeEvidence,
        hasAfterEvidence: hasAfterEvidence,
        isTestData: job.isTestData == true,
        testRunId: job.testRunId,
      ),
    );
  }

  /// Discovery operator primary CTA — Phase 04 travel/report directives.
  static CurrentActionResult discoveryOperatorPrimaryDirective(
    JobCard job, {
    required String viewerUid,
  }) {
    final assigned =
        job.assignedDiscoveryOperatorId == viewerUid ||
        job.selectedDiscoveryOperatorId == viewerUid;
    return CurrentActionResolver.fromJob(
      job,
      base: CurrentActionResolveContext(
        actorKey: 'supertest:discovery_operator',
        workspace: 'discovery',
        authenticatedUid: viewerUid,
        subjectType: 'job',
        subjectId: job.id,
        assignmentActive: assigned,
        isTestData: job.isTestData == true,
        testRunId: job.testRunId,
      ),
    );
  }

  static int timelineIndex(String? status) =>
      JobStatusMapper.timelineIndexForStatus(status);

  static int timelineIndexForJob(JobCard job) =>
      JobStatusMapper.timelineIndex(job);
}
