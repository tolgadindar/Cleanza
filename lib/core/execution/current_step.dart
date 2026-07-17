/// Canonical field-execution step keys shared by all Cleanza workspaces.
class CurrentStepKey {
  CurrentStepKey._();

  static const paymentPending = 'payment_pending';
  static const assignmentRequired = 'assignment_required';
  static const acceptAssignment = 'accept_assignment';
  static const depart = 'depart';
  static const arrive = 'arrive';
  static const startWork = 'start_work';
  static const beforeEvidence = 'before_evidence';
  static const afterEvidence = 'after_evidence';
  static const completeWork = 'complete_work';
  static const leaderReview = 'leader_review';
  static const customerApproval = 'customer_approval';
  static const waitingOtherActor = 'waiting_other_actor';
  static const completed = 'completed';
}

/// Wire action keys (callable / client).
class CurrentStepActionKey {
  CurrentStepActionKey._();

  static const accept = 'accept';
  static const enRoute = 'en_route';
  static const arrived = 'arrived';
  static const start = 'start';
  static const beforeEvidence = 'before_evidence';
  static const afterEvidence = 'after_evidence';
  static const complete = 'complete';
  static const leaderApprove = 'leader_approve';
  static const customerOtp = 'customer_otp';
  static const customerFinal = 'customer_final';
  static const pay = 'pay';
  static const none = 'none';
}

enum CurrentStepActorRole {
  worker,
  teamOwner,
  teamLeader,
  customer,
  requester,
  viewer,
}

/// Snapshot returned by [CurrentStepResolver] — single UI source of truth.
class CurrentStepSnapshot {
  const CurrentStepSnapshot({
    required this.currentStepKey,
    required this.currentStepLabel,
    required this.currentStatusDescription,
    required this.primaryActionKey,
    required this.primaryActionLabel,
    required this.actorMayExecute,
    this.activeProjectId,
    this.activePhaseId,
    this.activeWorkPackageId,
    this.activeAssignmentId,
    this.activeMilestoneId,
    this.waitingReason,
    this.completedStepSummary,
    this.nextStepKeyInternal,
    this.packageTitle,
    this.assignedWorkerName,
    this.rawBlocked = false,
  });

  final String? activeProjectId;
  final String? activePhaseId;
  final String? activeWorkPackageId;
  final String? activeAssignmentId;
  final String? activeMilestoneId;
  final String currentStepKey;
  final String currentStepLabel;
  final String currentStatusDescription;
  final String primaryActionKey;
  final String primaryActionLabel;
  final bool actorMayExecute;
  final String? waitingReason;
  final String? completedStepSummary;
  final String? nextStepKeyInternal;
  final String? packageTitle;
  final String? assignedWorkerName;
  final bool rawBlocked;

  bool get hasPrimaryAction =>
      actorMayExecute &&
      primaryActionKey.isNotEmpty &&
      primaryActionKey != CurrentStepActionKey.none;
}

/// Minimal assignment + evidence facts for resolution (role-agnostic).
class AssignmentStepFacts {
  const AssignmentStepFacts({
    required this.assignmentId,
    required this.memberId,
    required this.assignmentStatus,
    this.workPackageId,
    this.milestoneId,
    this.memberName,
    this.packageTitle,
    this.acceptedAt,
    this.enRouteAt,
    this.arrivedAt,
    this.startedAt,
    this.completedAt,
    this.leaderApprovedAt,
    this.hasBeforeEvidence = false,
    this.hasAfterEvidence = false,
    this.parentJobId,
    this.teamProjectId,
  });

  final String assignmentId;
  final String memberId;
  final String assignmentStatus;
  final String? workPackageId;
  final String? milestoneId;
  final String? memberName;
  final String? packageTitle;
  final DateTime? acceptedAt;
  final DateTime? enRouteAt;
  final DateTime? arrivedAt;
  final DateTime? startedAt;
  final DateTime? completedAt;
  final DateTime? leaderApprovedAt;
  final bool hasBeforeEvidence;
  final bool hasAfterEvidence;
  final String? parentJobId;
  final String? teamProjectId;

  factory AssignmentStepFacts.fromMap(
    Map<String, dynamic> map, {
    required String assignmentId,
    bool hasBeforeEvidence = false,
    bool hasAfterEvidence = false,
  }) {
    DateTime? ts(dynamic v) {
      if (v == null) return null;
      if (v is DateTime) return v;
      try {
        // Firestore Timestamp
        return (v as dynamic).toDate() as DateTime?;
      } catch (_) {
        return null;
      }
    }

    return AssignmentStepFacts(
      assignmentId: assignmentId,
      memberId: map['memberId']?.toString() ?? '',
      assignmentStatus: map['assignmentStatus']?.toString() ?? '',
      workPackageId:
          map['workPackageId']?.toString() ?? map['workItemId']?.toString(),
      milestoneId: map['milestoneId']?.toString(),
      memberName: map['memberNameSnapshot']?.toString(),
      packageTitle:
          map['workPackageTitleSnapshot']?.toString() ??
          map['packageTitleSnapshot']?.toString(),
      acceptedAt: ts(map['acceptedAt']),
      enRouteAt: ts(map['enRouteAt']),
      arrivedAt: ts(map['arrivedAt']),
      startedAt: ts(map['startedAt']),
      completedAt: ts(map['completedAt']),
      leaderApprovedAt: ts(map['leaderApprovedAt']),
      hasBeforeEvidence: hasBeforeEvidence,
      hasAfterEvidence: hasAfterEvidence,
      parentJobId:
          map['projectId']?.toString() ?? map['parentJobId']?.toString(),
      teamProjectId: map['teamProjectId']?.toString(),
    );
  }
}
