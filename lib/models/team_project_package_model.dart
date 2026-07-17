import 'package:cloud_firestore/cloud_firestore.dart';

import '../core/teams/team_constants.dart';

class TeamProjectPackageModel {
  const TeamProjectPackageModel({
    required this.packageId,
    required this.parentJobId,
    required this.customerId,
    required this.status,
    this.customerActorKey,
    this.testRunId,
    this.isTestData = false,
    this.city,
    this.district,
    this.neighborhoodMasked,
    this.projectTitle,
    this.projectSummary,
    this.workPlanSnapshot,
    this.workPackageSnapshot = const [],
    this.includedWorkPackageIds = const [],
    this.projectId,
    this.delegationScopeType = 'entire_project',
    this.requiredTrades = const [],
    this.requiredCategoryIds = const [],
    this.requiredServiceIds = const [],
    this.measurements,
    this.riskSummary,
    this.mediaRefs,
    this.phaseCount = 0,
    this.estimatedScope,
    this.teamEligibilityRequirements,
    this.offerCount = 0,
    this.customerExecutionModel = 'team',
    this.selectedOfferId,
    this.selectedTeamId,
    this.createdAt,
    this.publishedAt,
    this.closedAt,
    this.updatedAt,
  });

  final String packageId;
  final String parentJobId;
  final String customerId;
  final String? customerActorKey;
  final String? testRunId;
  final bool isTestData;
  final String? city;
  final String? district;
  final String? neighborhoodMasked;
  final String? projectTitle;
  final String? projectSummary;
  final Map<String, dynamic>? workPlanSnapshot;
  final List<Map<String, dynamic>> workPackageSnapshot;
  final List<String> includedWorkPackageIds;
  final String? projectId;
  final String delegationScopeType;
  final List<String> requiredTrades;
  final List<String> requiredCategoryIds;
  final List<String> requiredServiceIds;
  final dynamic measurements;
  final dynamic riskSummary;
  final dynamic mediaRefs;
  final int phaseCount;
  final String? estimatedScope;
  final Map<String, dynamic>? teamEligibilityRequirements;
  final String status;
  final int offerCount;
  final String customerExecutionModel;
  final String? selectedOfferId;
  final String? selectedTeamId;
  final DateTime? createdAt;
  final DateTime? publishedAt;
  final DateTime? closedAt;
  final DateTime? updatedAt;

  bool get isOpenForOffers => status == TeamPackageStatus.openForTeamOffers;

  factory TeamProjectPackageModel.fromMap(
    Map<String, dynamic> map, {
    String? id,
  }) {
    DateTime? readTs(dynamic v) {
      if (v is Timestamp) return v.toDate();
      if (v is DateTime) return v;
      return null;
    }

    List<String> readList(dynamic v) {
      if (v is! List) return const [];
      return v.map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
    }

    Map<String, dynamic>? readMap(dynamic v) {
      if (v is Map<String, dynamic>) return v;
      if (v is Map) return Map<String, dynamic>.from(v);
      return null;
    }

    return TeamProjectPackageModel(
      packageId: id ?? map['packageId']?.toString() ?? '',
      parentJobId: map['parentJobId']?.toString() ?? '',
      customerId: map['customerId']?.toString() ?? '',
      customerActorKey: map['customerActorKey']?.toString(),
      testRunId: map['testRunId']?.toString(),
      isTestData: map['isTestData'] == true,
      city: map['city']?.toString(),
      district: map['district']?.toString(),
      neighborhoodMasked: map['neighborhoodMasked']?.toString(),
      projectTitle: map['projectTitle']?.toString(),
      projectSummary: map['projectSummary']?.toString(),
      workPlanSnapshot: readMap(map['workPlanSnapshot']),
      workPackageSnapshot: (map['workPackageSnapshot'] is List)
          ? (map['workPackageSnapshot'] as List)
                .whereType<Map>()
                .map((e) => Map<String, dynamic>.from(e))
                .toList()
          : const [],
      includedWorkPackageIds: readList(map['includedWorkPackageIds']),
      projectId: map['projectId']?.toString() ?? map['parentJobId']?.toString(),
      delegationScopeType:
          map['delegationScopeType']?.toString() ?? 'entire_project',
      requiredTrades: readList(map['requiredTrades']),
      requiredCategoryIds: readList(map['requiredCategoryIds']),
      requiredServiceIds: readList(map['requiredServiceIds']),
      measurements: map['measurements'],
      riskSummary: map['riskSummary'],
      mediaRefs: map['mediaRefs'],
      phaseCount: (map['phaseCount'] as num?)?.toInt() ?? 0,
      estimatedScope: map['estimatedScope']?.toString(),
      teamEligibilityRequirements: readMap(map['teamEligibilityRequirements']),
      status: map['status']?.toString() ?? TeamPackageStatus.draft,
      offerCount: (map['offerCount'] as num?)?.toInt() ?? 0,
      customerExecutionModel:
          map['customerExecutionModel']?.toString() ?? 'team',
      selectedOfferId: map['selectedOfferId']?.toString(),
      selectedTeamId: map['selectedTeamId']?.toString(),
      createdAt: readTs(map['createdAt']),
      publishedAt: readTs(map['publishedAt']),
      closedAt: readTs(map['closedAt']),
      updatedAt: readTs(map['updatedAt']),
    );
  }
}
