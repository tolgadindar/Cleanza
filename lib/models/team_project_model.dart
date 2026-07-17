import 'package:cloud_firestore/cloud_firestore.dart';

import '../core/teams/team_constants.dart';

class TeamProjectModel {
  const TeamProjectModel({
    required this.teamProjectId,
    required this.parentJobId,
    required this.packageId,
    required this.selectedTeamOfferId,
    required this.customerId,
    required this.teamId,
    required this.status,
    this.customerActorKey,
    this.teamNameSnapshot,
    this.teamLeaderIds = const [],
    this.projectTitle,
    this.projectSummary,
    this.workPlanSnapshot,
    this.requiredTrades = const [],
    this.paymentStatus = 'pending',
    this.milestoneStatus,
    this.currentMilestoneIndex = 0,
    this.progressPercent = 0,
    this.customerTotal = 0,
    this.providerProjectPrice = 0,
    this.cleanzaCommission = 0,
    this.commissionVat = 0,
    this.iyzicoFeeGross = 0,
    this.isTestData = false,
    this.testRunId,
    this.isMockPayment = false,
    this.paymentProvider,
    this.startedAt,
    this.estimatedCompletionAt,
    this.completedAt,
    this.cancelledAt,
    this.paidAt,
    this.createdAt,
    this.updatedAt,
  });

  final String teamProjectId;
  final String parentJobId;
  final String packageId;
  final String selectedTeamOfferId;
  final String customerId;
  final String? customerActorKey;
  final String teamId;
  final String? teamNameSnapshot;
  final List<String> teamLeaderIds;
  final String? projectTitle;
  final String? projectSummary;
  final Map<String, dynamic>? workPlanSnapshot;
  final List<String> requiredTrades;
  final String status;
  final String paymentStatus;
  final String? milestoneStatus;
  final int currentMilestoneIndex;
  final double progressPercent;
  final double customerTotal;
  final double providerProjectPrice;
  final double cleanzaCommission;
  final double commissionVat;
  final double iyzicoFeeGross;
  final bool isTestData;
  final String? testRunId;
  final bool isMockPayment;
  final String? paymentProvider;
  final DateTime? startedAt;
  final DateTime? estimatedCompletionAt;
  final DateTime? completedAt;
  final DateTime? cancelledAt;
  final DateTime? paidAt;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  bool get needsPayment =>
      status == TeamProjectStatus.paymentPending || paymentStatus == 'pending';

  factory TeamProjectModel.fromMap(Map<String, dynamic> map, {String? id}) {
    DateTime? ts(dynamic v) {
      if (v is Timestamp) return v.toDate();
      if (v is DateTime) return v;
      return null;
    }

    List<String> list(dynamic v) {
      if (v is! List) return const [];
      return v.map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
    }

    return TeamProjectModel(
      teamProjectId: id ?? map['teamProjectId']?.toString() ?? '',
      parentJobId: map['parentJobId']?.toString() ?? '',
      packageId: map['packageId']?.toString() ?? '',
      selectedTeamOfferId: map['selectedTeamOfferId']?.toString() ?? '',
      customerId: map['customerId']?.toString() ?? '',
      customerActorKey: map['customerActorKey']?.toString(),
      teamId: map['teamId']?.toString() ?? '',
      teamNameSnapshot: map['teamNameSnapshot']?.toString(),
      teamLeaderIds: list(map['teamLeaderIds']),
      projectTitle: map['projectTitle']?.toString(),
      projectSummary: map['projectSummary']?.toString(),
      workPlanSnapshot: map['workPlanSnapshot'] is Map
          ? Map<String, dynamic>.from(map['workPlanSnapshot'] as Map)
          : null,
      requiredTrades: list(map['requiredTrades']),
      status: map['status']?.toString() ?? TeamProjectStatus.paymentPending,
      paymentStatus: map['paymentStatus']?.toString() ?? 'pending',
      milestoneStatus: map['milestoneStatus']?.toString(),
      currentMilestoneIndex:
          (map['currentMilestoneIndex'] as num?)?.toInt() ?? 0,
      progressPercent: (map['progressPercent'] as num?)?.toDouble() ?? 0,
      customerTotal: (map['customerTotal'] as num?)?.toDouble() ?? 0,
      providerProjectPrice:
          (map['providerProjectPrice'] as num?)?.toDouble() ?? 0,
      cleanzaCommission: (map['cleanzaCommission'] as num?)?.toDouble() ?? 0,
      commissionVat: (map['commissionVat'] as num?)?.toDouble() ?? 0,
      iyzicoFeeGross: (map['iyzicoFeeGross'] as num?)?.toDouble() ?? 0,
      isTestData: map['isTestData'] == true,
      testRunId: map['testRunId']?.toString(),
      isMockPayment: map['isMockPayment'] == true,
      paymentProvider: map['paymentProvider']?.toString(),
      startedAt: ts(map['startedAt']),
      estimatedCompletionAt: ts(map['estimatedCompletionAt']),
      completedAt: ts(map['completedAt']),
      cancelledAt: ts(map['cancelledAt']),
      paidAt: ts(map['paidAt']),
      createdAt: ts(map['createdAt']),
      updatedAt: ts(map['updatedAt']),
    );
  }
}

class TeamMilestoneModel {
  const TeamMilestoneModel({
    required this.milestoneId,
    required this.title,
    required this.status,
    this.description,
    this.phaseIndex = 0,
    this.sequenceIndex = 0,
    this.dependencyMilestoneIds = const [],
    this.canStartInParallel = false,
    this.includedWorkPackageIds = const [],
    this.includedWorkItemIds = const [],
    this.requiredCategoryIds = const [],
    this.assignedMemberIds = const [],
    this.assignedLeaderId,
    this.providerAmount = 0,
    this.customerAmount = 0,
    this.percentage = 0,
    this.paymentReleaseStatus = 'pending',
    this.customerApprovalStatus = 'pending',
    this.otpRequired = true,
    this.otpVerifiedAt,
    this.startedAt,
    this.completedAt,
    this.approvedAt,
    this.releasedAt,
    this.createdAt,
    this.updatedAt,
  });

  final String milestoneId;
  final String title;
  final String? description;
  final int phaseIndex;
  final int sequenceIndex;
  final List<String> dependencyMilestoneIds;
  final bool canStartInParallel;

  /// Canonical child job IDs for this milestone (preferred).
  final List<String> includedWorkPackageIds;

  /// Legacy alias written by CF alongside [includedWorkPackageIds].
  final List<String> includedWorkItemIds;
  final List<String> requiredCategoryIds;
  final List<String> assignedMemberIds;
  final String? assignedLeaderId;
  final double providerAmount;
  final double customerAmount;
  final double percentage;
  final String status;
  final String paymentReleaseStatus;
  final String customerApprovalStatus;
  final bool otpRequired;
  final DateTime? otpVerifiedAt;
  final DateTime? startedAt;
  final DateTime? completedAt;
  final DateTime? approvedAt;
  final DateTime? releasedAt;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  /// Deduped canonical work-package IDs for assignment payloads.
  List<String> get canonicalWorkPackageIds {
    final primary = includedWorkPackageIds
        .map((e) => e.trim())
        .where((e) => e.isNotEmpty)
        .toList();
    final source = primary.isNotEmpty
        ? primary
        : includedWorkItemIds
              .map((e) => e.trim())
              .where((e) => e.isNotEmpty)
              .toList();
    final out = <String>[];
    final seen = <String>{};
    for (final id in source) {
      if (seen.contains(id)) continue;
      seen.add(id);
      out.add(id);
    }
    return out;
  }

  factory TeamMilestoneModel.fromMap(Map<String, dynamic> map, {String? id}) {
    DateTime? ts(dynamic v) {
      if (v is Timestamp) return v.toDate();
      if (v is DateTime) return v;
      return null;
    }

    List<String> list(dynamic v) {
      if (v is! List) return const [];
      return v.map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
    }

    final wpIds = list(map['includedWorkPackageIds']);
    final itemIds = list(map['includedWorkItemIds']);

    return TeamMilestoneModel(
      milestoneId: id ?? map['milestoneId']?.toString() ?? '',
      title: map['title']?.toString() ?? '',
      description: map['description']?.toString(),
      phaseIndex: (map['phaseIndex'] as num?)?.toInt() ?? 0,
      sequenceIndex: (map['sequenceIndex'] as num?)?.toInt() ?? 0,
      dependencyMilestoneIds: list(map['dependencyMilestoneIds']),
      canStartInParallel: map['canStartInParallel'] == true,
      includedWorkPackageIds: wpIds.isNotEmpty ? wpIds : itemIds,
      includedWorkItemIds: itemIds.isNotEmpty ? itemIds : wpIds,
      requiredCategoryIds: list(map['requiredCategoryIds']),
      assignedMemberIds: list(map['assignedMemberIds']),
      assignedLeaderId: map['assignedLeaderId']?.toString(),
      providerAmount: (map['providerAmount'] as num?)?.toDouble() ?? 0,
      customerAmount: (map['customerAmount'] as num?)?.toDouble() ?? 0,
      percentage: (map['percentage'] as num?)?.toDouble() ?? 0,
      status:
          map['status']?.toString() ?? TeamMilestoneStatus.waitingAssignment,
      paymentReleaseStatus:
          map['paymentReleaseStatus']?.toString() ?? 'pending',
      customerApprovalStatus:
          map['customerApprovalStatus']?.toString() ?? 'pending',
      otpRequired: map['otpRequired'] != false,
      otpVerifiedAt: ts(map['otpVerifiedAt']),
      startedAt: ts(map['startedAt']),
      completedAt: ts(map['completedAt']),
      approvedAt: ts(map['approvedAt']),
      releasedAt: ts(map['releasedAt']),
      createdAt: ts(map['createdAt']),
      updatedAt: ts(map['updatedAt']),
    );
  }
}
