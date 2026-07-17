import '../teams/team_constants.dart';
import 'current_step.dart';
import 'current_step_labels.dart';

/// Single canonical current-step resolver for all Cleanza workspaces.
///
/// Screens must not invent parallel step logic — call [resolveAssignment]
/// (or payment/assignment-required helpers) and render [CurrentStepSnapshot].
class CurrentStepResolver {
  CurrentStepResolver._();

  /// Ordered field-execution sequence (after assignment exists).
  static const fieldSequence = <String>[
    CurrentStepKey.acceptAssignment,
    CurrentStepKey.depart,
    CurrentStepKey.arrive,
    CurrentStepKey.startWork,
    CurrentStepKey.beforeEvidence,
    CurrentStepKey.afterEvidence,
    CurrentStepKey.completeWork,
    CurrentStepKey.leaderReview,
    CurrentStepKey.customerApproval,
    CurrentStepKey.completed,
  ];

  static CurrentStepSnapshot resolvePaymentPending({
    required CurrentStepActorRole role,
    String? projectId,
    String? teamProjectId,
    String? packageTitle,
  }) {
    final isCustomer =
        role == CurrentStepActorRole.customer ||
        role == CurrentStepActorRole.requester;
    return CurrentStepSnapshot(
      activeProjectId: projectId,
      activeWorkPackageId: null,
      currentStepKey: CurrentStepKey.paymentPending,
      currentStepLabel: CurrentStepLabels.stepLabel(
        CurrentStepKey.paymentPending,
      ),
      currentStatusDescription: isCustomer
          ? CurrentStepLabels.requesterProgress(CurrentStepKey.paymentPending)
          : CurrentStepLabels.stepLabel(CurrentStepKey.paymentPending),
      primaryActionKey: isCustomer
          ? CurrentStepActionKey.pay
          : CurrentStepActionKey.none,
      primaryActionLabel: CurrentStepLabels.actionLabel(
        CurrentStepActionKey.pay,
      ),
      actorMayExecute: isCustomer,
      waitingReason: isCustomer
          ? null
          : 'Müşteri proje ödemesini tamamlayana kadar bekleniyor.',
      packageTitle: packageTitle,
      nextStepKeyInternal: CurrentStepKey.assignmentRequired,
    );
  }

  static CurrentStepSnapshot resolveAssignmentRequired({
    required CurrentStepActorRole role,
    String? projectId,
    String? milestoneId,
    String? packageTitle,
  }) {
    final canAssign =
        role == CurrentStepActorRole.teamOwner ||
        role == CurrentStepActorRole.teamLeader;
    return CurrentStepSnapshot(
      activeProjectId: projectId,
      activeMilestoneId: milestoneId,
      currentStepKey: CurrentStepKey.assignmentRequired,
      currentStepLabel: CurrentStepLabels.stepLabel(
        CurrentStepKey.assignmentRequired,
      ),
      currentStatusDescription: canAssign
          ? 'Bu aşama için nitelikli üye atayın.'
          : 'Ekip lideri üye ataması yapana kadar bekleniyor.',
      primaryActionKey: canAssign ? 'assign_member' : CurrentStepActionKey.none,
      primaryActionLabel: canAssign ? 'Üye Ata' : '',
      actorMayExecute: canAssign,
      waitingReason: canAssign
          ? null
          : 'Atama sonrası görevleriniz burada görünür.',
      packageTitle: packageTitle,
      nextStepKeyInternal: CurrentStepKey.acceptAssignment,
    );
  }

  /// Resolve the single current step for an assignment + evidence facts.
  static CurrentStepSnapshot resolveAssignment({
    required AssignmentStepFacts facts,
    required CurrentStepActorRole role,
    required String? viewerUid,
    bool milestoneAwaitingCustomer = false,
    bool projectFinalApproval = false,
  }) {
    final isWorker =
        viewerUid != null &&
        viewerUid.isNotEmpty &&
        viewerUid == facts.memberId;
    final isLeader =
        role == CurrentStepActorRole.teamOwner ||
        role == CurrentStepActorRole.teamLeader;
    final isRequester =
        role == CurrentStepActorRole.customer ||
        role == CurrentStepActorRole.requester;

    final st = facts.assignmentStatus.trim();
    if (st == TeamAssignmentStatus.cancelled ||
        st == TeamAssignmentStatus.rejected ||
        st == TeamAssignmentStatus.replaced) {
      return CurrentStepSnapshot(
        activeProjectId: facts.parentJobId,
        activeWorkPackageId: facts.workPackageId,
        activeAssignmentId: facts.assignmentId,
        activeMilestoneId: facts.milestoneId,
        currentStepKey: CurrentStepKey.completed,
        currentStepLabel: CurrentStepLabels.assignmentStatusTurkish(st),
        currentStatusDescription: CurrentStepLabels.assignmentStatusTurkish(st),
        primaryActionKey: CurrentStepActionKey.none,
        primaryActionLabel: '',
        actorMayExecute: false,
        packageTitle: facts.packageTitle,
        assignedWorkerName: facts.memberName,
      );
    }

    final accepted =
        facts.acceptedAt != null ||
        st == TeamAssignmentStatus.accepted ||
        st == TeamAssignmentStatus.inProgress ||
        st == TeamAssignmentStatus.completed;
    final enRoute = facts.enRouteAt != null;
    final arrived = facts.arrivedAt != null;
    final started = facts.startedAt != null;
    final completed =
        facts.completedAt != null || st == TeamAssignmentStatus.completed;
    final leaderOk = facts.leaderApprovedAt != null;

    String step;
    String action;
    String? next;

    if (!accepted) {
      step = CurrentStepKey.acceptAssignment;
      action = CurrentStepActionKey.accept;
      next = CurrentStepKey.depart;
    } else if (!enRoute) {
      step = CurrentStepKey.depart;
      action = CurrentStepActionKey.enRoute;
      next = CurrentStepKey.arrive;
    } else if (!arrived) {
      step = CurrentStepKey.arrive;
      action = CurrentStepActionKey.arrived;
      next = CurrentStepKey.startWork;
    } else if (!started) {
      step = CurrentStepKey.startWork;
      action = CurrentStepActionKey.start;
      next = CurrentStepKey.beforeEvidence;
    } else if (!facts.hasBeforeEvidence) {
      step = CurrentStepKey.beforeEvidence;
      action = CurrentStepActionKey.beforeEvidence;
      next = CurrentStepKey.afterEvidence;
    } else if (!facts.hasAfterEvidence) {
      step = CurrentStepKey.afterEvidence;
      action = CurrentStepActionKey.afterEvidence;
      next = CurrentStepKey.completeWork;
    } else if (!completed) {
      step = CurrentStepKey.completeWork;
      action = CurrentStepActionKey.complete;
      next = CurrentStepKey.leaderReview;
    } else if (!leaderOk) {
      step = CurrentStepKey.leaderReview;
      action = CurrentStepActionKey.leaderApprove;
      next = CurrentStepKey.customerApproval;
    } else if (milestoneAwaitingCustomer || projectFinalApproval) {
      step = CurrentStepKey.customerApproval;
      action = projectFinalApproval
          ? CurrentStepActionKey.customerFinal
          : CurrentStepActionKey.customerOtp;
      next = CurrentStepKey.completed;
    } else {
      step = CurrentStepKey.completed;
      action = CurrentStepActionKey.none;
      next = null;
    }

    final workerActions = {
      CurrentStepActionKey.accept,
      CurrentStepActionKey.enRoute,
      CurrentStepActionKey.arrived,
      CurrentStepActionKey.start,
      CurrentStepActionKey.beforeEvidence,
      CurrentStepActionKey.afterEvidence,
      CurrentStepActionKey.complete,
    };

    bool mayExecute = false;
    String? waiting;

    if (isRequester) {
      mayExecute = step == CurrentStepKey.customerApproval;
      waiting = mayExecute ? null : CurrentStepLabels.requesterProgress(step);
    } else if (step == CurrentStepKey.leaderReview) {
      mayExecute = isLeader;
      waiting = mayExecute
          ? null
          : CurrentStepLabels.leaderReviewStatusDescription(mayExecute: false);
    } else if (step == CurrentStepKey.customerApproval) {
      mayExecute = false;
      waiting = 'Müşteri onayı bekleniyor.';
    } else if (workerActions.contains(action)) {
      // Worker executes field steps; leader who is also assigned may execute.
      mayExecute = isWorker;
      if (!mayExecute && isLeader) {
        waiting =
            'Atanan üye (${facts.memberName ?? 'üye'}) adımını tamamlıyor: '
            '${CurrentStepLabels.stepLabel(step)}.';
      } else if (!mayExecute) {
        waiting = 'Bu görev size atanmadı.';
      }
    } else if (step == CurrentStepKey.completed) {
      mayExecute = false;
    }

    final description = isRequester
        ? CurrentStepLabels.requesterProgress(step)
        : step == CurrentStepKey.leaderReview && mayExecute
        ? CurrentStepLabels.leaderReviewStatusDescription(mayExecute: true)
        : (waiting ?? CurrentStepLabels.stepLabel(step));

    return CurrentStepSnapshot(
      activeProjectId: facts.parentJobId,
      activeWorkPackageId: facts.workPackageId,
      activeAssignmentId: facts.assignmentId,
      activeMilestoneId: facts.milestoneId,
      currentStepKey: step,
      currentStepLabel: CurrentStepLabels.stepLabel(step),
      currentStatusDescription: description,
      primaryActionKey: mayExecute ? action : CurrentStepActionKey.none,
      primaryActionLabel: mayExecute
          ? CurrentStepLabels.actionLabel(action)
          : '',
      actorMayExecute: mayExecute,
      waitingReason: mayExecute || isRequester ? null : waiting,
      completedStepSummary: _completedSummary(
        accepted: accepted,
        enRoute: enRoute,
        arrived: arrived,
        started: started,
        before: facts.hasBeforeEvidence,
        after: facts.hasAfterEvidence,
        completed: completed,
        leaderOk: leaderOk,
      ),
      nextStepKeyInternal: next,
      packageTitle: facts.packageTitle,
      assignedWorkerName: facts.memberName,
    );
  }

  /// Whether [action] is the only legal next field action for [facts].
  static bool isActionAllowed({
    required AssignmentStepFacts facts,
    required String action,
  }) {
    final snap = resolveAssignment(
      facts: facts,
      role: CurrentStepActorRole.worker,
      viewerUid: facts.memberId,
    );
    if (action == CurrentStepActionKey.leaderApprove) {
      return snap.currentStepKey == CurrentStepKey.leaderReview;
    }
    return snap.primaryActionKey == action;
  }

  static String? _completedSummary({
    required bool accepted,
    required bool enRoute,
    required bool arrived,
    required bool started,
    required bool before,
    required bool after,
    required bool completed,
    required bool leaderOk,
  }) {
    final parts = <String>[];
    if (accepted) parts.add('Kabul');
    if (enRoute) parts.add('Yola çıkış');
    if (arrived) parts.add('Varış');
    if (started) parts.add('Başlama');
    if (before) parts.add('Başlangıç kanıtı');
    if (after) parts.add('Bitiriş kanıtı');
    if (completed) parts.add('Bitirme');
    if (leaderOk) parts.add('Lider incelemesi');
    if (parts.isEmpty) return null;
    return parts.join(' → ');
  }
}
