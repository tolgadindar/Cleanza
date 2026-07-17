import 'package:cloud_firestore/cloud_firestore.dart';

import '../core/teams/team_constants.dart';

class TeamTradeBreakdownRow {
  const TeamTradeBreakdownRow({
    required this.title,
    required this.providerPrice,
    this.workPackageId,
    this.phaseId,
    this.categoryId,
    this.subcategoryId,
    this.serviceId,
    this.scopeSummarySnapshot,
    this.estimatedDays = 1,
    this.assignedQualifiedMemberIds = const [],
    this.materialIncluded,
    this.materialResponsibility,
    this.includedInAnotherWorkPackageId,
    this.notes,
  });

  final String? workPackageId;
  final String? phaseId;
  final String? categoryId;
  final String? subcategoryId;
  final String? serviceId;
  final String title;
  final String? scopeSummarySnapshot;
  final double providerPrice;
  final int estimatedDays;
  final List<String> assignedQualifiedMemberIds;
  final bool? materialIncluded;
  final String? materialResponsibility;
  final String? includedInAnotherWorkPackageId;
  final String? notes;

  factory TeamTradeBreakdownRow.fromMap(Map<String, dynamic> map) {
    return TeamTradeBreakdownRow(
      workPackageId: map['workPackageId']?.toString(),
      phaseId: map['phaseId']?.toString(),
      categoryId: map['categoryId']?.toString(),
      subcategoryId: map['subcategoryId']?.toString(),
      serviceId: map['serviceId']?.toString(),
      title: map['title']?.toString() ?? map['titleSnapshot']?.toString() ?? '',
      scopeSummarySnapshot:
          map['scopeSummarySnapshot']?.toString() ??
          map['scopeSummary']?.toString(),
      providerPrice: (map['providerPrice'] as num?)?.toDouble() ?? 0,
      estimatedDays: (map['estimatedDays'] as num?)?.toInt() ?? 1,
      assignedQualifiedMemberIds: (map['assignedQualifiedMemberIds'] is List)
          ? (map['assignedQualifiedMemberIds'] as List)
                .map((e) => e.toString())
                .toList()
          : const [],
      materialIncluded: map['materialIncluded'] as bool?,
      materialResponsibility: map['materialResponsibility']?.toString(),
      includedInAnotherWorkPackageId: map['includedInAnotherWorkPackageId']
          ?.toString(),
      notes: map['notes']?.toString(),
    );
  }

  Map<String, dynamic> toMap() => {
    if (workPackageId != null) 'workPackageId': workPackageId,
    if (phaseId != null) 'phaseId': phaseId,
    if (categoryId != null) 'categoryId': categoryId,
    if (subcategoryId != null) 'subcategoryId': subcategoryId,
    if (serviceId != null) 'serviceId': serviceId,
    'title': title,
    'titleSnapshot': title,
    if (scopeSummarySnapshot != null)
      'scopeSummarySnapshot': scopeSummarySnapshot,
    'providerPrice': providerPrice,
    'estimatedDays': estimatedDays,
    'assignedQualifiedMemberIds': assignedQualifiedMemberIds,
    if (materialIncluded != null) 'materialIncluded': materialIncluded,
    if (materialResponsibility != null)
      'materialResponsibility': materialResponsibility,
    if (includedInAnotherWorkPackageId != null)
      'includedInAnotherWorkPackageId': includedInAnotherWorkPackageId,
    if (notes != null) 'notes': notes,
  };
}

class TeamProjectOfferModel {
  const TeamProjectOfferModel({
    required this.offerId,
    required this.packageId,
    required this.parentJobId,
    required this.teamId,
    required this.customerId,
    required this.providerProjectPrice,
    required this.customerTotal,
    required this.status,
    this.projectId,
    this.teamNameSnapshot,
    this.teamLogoSnapshot,
    this.teamRatingSnapshot = 0,
    this.teamCompletedProjectCountSnapshot = 0,
    this.teamLeaderSnapshot,
    this.customerActorKey,
    this.teamActorKey,
    this.testActorKey,
    this.testRunId,
    this.isTestData = false,
    this.cleanzaCommission = 0,
    this.commissionVat = 0,
    this.iyzicoFeeGross = 0,
    this.estimatedDurationDays = 1,
    this.proposedStartDate,
    this.materialIncluded = false,
    this.materialNotes,
    this.guaranteeDays = 0,
    this.generalNote,
    this.tradeBreakdown = const [],
    this.milestones = const [],
    this.proposedMemberPlan,
    this.createdByUserId,
    this.createdAt,
    this.updatedAt,
    this.acceptedAt,
    this.rejectedAt,
    this.withdrawnAt,
  });

  final String offerId;
  final String packageId;
  final String parentJobId;
  final String? projectId;
  final String teamId;
  final String? teamNameSnapshot;
  final String? teamLogoSnapshot;
  final double teamRatingSnapshot;
  final int teamCompletedProjectCountSnapshot;
  final String? teamLeaderSnapshot;
  final String customerId;
  final String? customerActorKey;
  final String? teamActorKey;
  final String? testActorKey;
  final String? testRunId;
  final bool isTestData;
  final double providerProjectPrice;
  final double cleanzaCommission;
  final double commissionVat;
  final double iyzicoFeeGross;
  final double customerTotal;
  final int estimatedDurationDays;
  final DateTime? proposedStartDate;
  final bool materialIncluded;
  final String? materialNotes;
  final int guaranteeDays;
  final String? generalNote;
  final List<TeamTradeBreakdownRow> tradeBreakdown;
  final List<Map<String, dynamic>> milestones;
  final Map<String, dynamic>? proposedMemberPlan;
  final String status;
  final String? createdByUserId;
  final DateTime? createdAt;
  final DateTime? updatedAt;
  final DateTime? acceptedAt;
  final DateTime? rejectedAt;
  final DateTime? withdrawnAt;

  factory TeamProjectOfferModel.fromMap(
    Map<String, dynamic> map, {
    String? id,
  }) {
    DateTime? readTs(dynamic v) {
      if (v is Timestamp) return v.toDate();
      if (v is DateTime) return v;
      return null;
    }

    final breakdown = <TeamTradeBreakdownRow>[];
    final raw = map['workPackageBreakdown'] ?? map['tradeBreakdown'];
    if (raw is List) {
      for (final row in raw) {
        if (row is Map) {
          breakdown.add(
            TeamTradeBreakdownRow.fromMap(Map<String, dynamic>.from(row)),
          );
        }
      }
    }

    final milestones = <Map<String, dynamic>>[];
    final rawMs = map['milestones'];
    if (rawMs is List) {
      for (final m in rawMs) {
        if (m is Map) milestones.add(Map<String, dynamic>.from(m));
      }
    }

    return TeamProjectOfferModel(
      offerId: id ?? map['offerId']?.toString() ?? '',
      packageId: map['packageId']?.toString() ?? '',
      parentJobId: map['parentJobId']?.toString() ?? '',
      projectId: map['projectId']?.toString() ?? map['parentJobId']?.toString(),
      teamId: map['teamId']?.toString() ?? '',
      teamNameSnapshot: map['teamNameSnapshot']?.toString(),
      teamLogoSnapshot: map['teamLogoSnapshot']?.toString(),
      teamRatingSnapshot: (map['teamRatingSnapshot'] as num?)?.toDouble() ?? 0,
      teamCompletedProjectCountSnapshot:
          (map['teamCompletedProjectCountSnapshot'] as num?)?.toInt() ?? 0,
      teamLeaderSnapshot: map['teamLeaderSnapshot']?.toString(),
      customerId: map['customerId']?.toString() ?? '',
      customerActorKey: map['customerActorKey']?.toString(),
      teamActorKey: map['teamActorKey']?.toString(),
      testActorKey: map['testActorKey']?.toString(),
      testRunId: map['testRunId']?.toString(),
      isTestData: map['isTestData'] == true,
      providerProjectPrice:
          (map['providerProjectPrice'] as num?)?.toDouble() ?? 0,
      cleanzaCommission: (map['cleanzaCommission'] as num?)?.toDouble() ?? 0,
      commissionVat: (map['commissionVat'] as num?)?.toDouble() ?? 0,
      iyzicoFeeGross: (map['iyzicoFeeGross'] as num?)?.toDouble() ?? 0,
      customerTotal: (map['customerTotal'] as num?)?.toDouble() ?? 0,
      estimatedDurationDays:
          (map['estimatedDurationDays'] as num?)?.toInt() ?? 1,
      proposedStartDate: readTs(map['proposedStartDate']),
      materialIncluded: map['materialIncluded'] == true,
      materialNotes: map['materialNotes']?.toString(),
      guaranteeDays: (map['guaranteeDays'] as num?)?.toInt() ?? 0,
      generalNote: map['generalNote']?.toString(),
      tradeBreakdown: breakdown,
      milestones: milestones,
      proposedMemberPlan: map['proposedMemberPlan'] is Map
          ? Map<String, dynamic>.from(map['proposedMemberPlan'] as Map)
          : null,
      status: map['status']?.toString() ?? TeamOfferStatus.draft,
      createdByUserId: map['createdByUserId']?.toString(),
      createdAt: readTs(map['createdAt']),
      updatedAt: readTs(map['updatedAt']),
      acceptedAt: readTs(map['acceptedAt']),
      rejectedAt: readTs(map['rejectedAt']),
      withdrawnAt: readTs(map['withdrawnAt']),
    );
  }
}
