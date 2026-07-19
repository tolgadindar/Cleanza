import 'package:cloud_firestore/cloud_firestore.dart';

import '../core/teams/team_constants.dart';
import '../core/teams/team_leader_authority.dart';

class TeamModel {
  const TeamModel({
    required this.teamId,
    required this.teamName,
    required this.ownerId,
    required this.status,
    this.teamLeaderId,
    this.leaderProviderId,
    this.teamLogoUrl,
    this.teamSummary,
    this.ownerName,
    this.city,
    this.province,
    this.districts = const [],
    this.memberIds = const [],
    this.approvedMemberIds = const [],
    this.leaderIds = const [],
    this.managerIds = const [],
    this.reserveMemberIds = const [],
    this.reserveMemberCount = 0,
    this.serviceIds = const [],
    this.serviceNames = const [],
    this.categoryIds = const [],
    this.categoryNames = const [],
    this.capacity = 3,
    this.recruitmentStatus = TeamRecruitmentStatus.applicationsClosed,
    this.activeProjectCount = 0,
    this.completedProjectCount = 0,
    this.averageRating = 0,
    this.teamRating = 0,
    this.providerRatingSeparate = true,
    this.badges = const [],
    this.verifiedSkills = const [],
    this.documentsApproved = false,
    this.trainingCompleted = false,
    this.isVerified = false,
    this.isActive = false,
    this.isTestData = false,
    this.isSuperTestTeam = false,
    this.isReusableSuperTestTeam = false,
    this.testRunId,
    this.createdAt,
    this.updatedAt,
    this.submittedForReviewAt,
    this.approvedAt,
    this.approvedBy,
    this.rejectedAt,
    this.suspendedAt,
    this.suspensionReason,
  });

  final String teamId;
  final String teamName;
  final String? teamLogoUrl;
  final String? teamSummary;
  final String ownerId;

  /// Canonical sole operational leader (preferred over [ownerId]/[leaderIds]).
  final String? teamLeaderId;
  final String? leaderProviderId;
  final String? ownerName;
  final String status;
  final String? city;
  final String? province;
  final List<String> districts;
  final List<String> memberIds;
  final List<String> approvedMemberIds;
  final List<String> leaderIds;
  final List<String> managerIds;
  final List<String> reserveMemberIds;
  final int reserveMemberCount;
  final List<String> serviceIds;
  final List<String> serviceNames;
  final List<String> categoryIds;
  final List<String> categoryNames;
  final int capacity;
  final String recruitmentStatus;
  final int activeProjectCount;
  final int completedProjectCount;
  final double averageRating;
  final double teamRating;
  final bool providerRatingSeparate;
  final List<String> badges;
  final List<String> verifiedSkills;
  final bool documentsApproved;
  final bool trainingCompleted;
  final bool isVerified;
  final bool isActive;
  final bool isTestData;
  final bool isSuperTestTeam;
  final bool isReusableSuperTestTeam;
  final String? testRunId;
  final DateTime? createdAt;
  final DateTime? updatedAt;
  final DateTime? submittedForReviewAt;
  final DateTime? approvedAt;
  final String? approvedBy;
  final DateTime? rejectedAt;
  final DateTime? suspendedAt;
  final String? suspensionReason;

  bool get canReceiveProjects =>
      status == TeamStatus.approved && isActive && documentsApproved;

  factory TeamModel.fromMap(Map<String, dynamic> map, {String? id}) {
    DateTime? readTs(dynamic v) {
      if (v is Timestamp) return v.toDate();
      if (v is DateTime) return v;
      return null;
    }

    List<String> readList(dynamic v) {
      if (v is! List) return const [];
      return v.map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
    }

    return TeamModel(
      teamId: id ?? map['teamId']?.toString() ?? '',
      teamName: map['teamName']?.toString() ?? '',
      teamLogoUrl: map['teamLogoUrl']?.toString(),
      teamSummary: map['teamSummary']?.toString(),
      ownerId: map['ownerId']?.toString() ?? '',
      teamLeaderId:
          map['teamLeaderId']?.toString() ??
          TeamLeaderAuthority.resolveTeamLeaderId(map),
      leaderProviderId:
          map['leaderProviderId']?.toString() ??
          map['teamLeaderId']?.toString() ??
          map['ownerId']?.toString(),
      ownerName: map['ownerName']?.toString(),
      status: map['status']?.toString() ?? TeamStatus.draft,
      city: map['city']?.toString(),
      province: map['province']?.toString() ?? map['city']?.toString(),
      districts: readList(map['districts']),
      memberIds: readList(map['memberIds']),
      approvedMemberIds: readList(map['approvedMemberIds']),
      leaderIds: readList(map['leaderIds']),
      managerIds: readList(map['managerIds']),
      reserveMemberIds: readList(map['reserveMemberIds']),
      reserveMemberCount: (map['reserveMemberCount'] as num?)?.toInt() ?? 0,
      serviceIds: readList(map['serviceIds']),
      serviceNames: readList(map['serviceNames']),
      categoryIds: readList(map['categoryIds']),
      categoryNames: readList(map['categoryNames']),
      capacity: (map['capacity'] as num?)?.toInt() ?? 3,
      recruitmentStatus:
          map['recruitmentStatus']?.toString() ??
          TeamRecruitmentStatus.applicationsClosed,
      activeProjectCount: (map['activeProjectCount'] as num?)?.toInt() ?? 0,
      completedProjectCount:
          (map['completedProjectCount'] as num?)?.toInt() ?? 0,
      averageRating: (map['averageRating'] as num?)?.toDouble() ?? 0,
      teamRating:
          (map['teamRating'] as num?)?.toDouble() ??
          (map['averageRating'] as num?)?.toDouble() ??
          0,
      providerRatingSeparate: map['providerRatingSeparate'] != false,
      badges: readList(map['badges']),
      verifiedSkills: readList(map['verifiedSkills']),
      documentsApproved: map['documentsApproved'] == true,
      trainingCompleted: map['trainingCompleted'] == true,
      isVerified: map['isVerified'] == true,
      isActive: map['isActive'] == true,
      isTestData: map['isTestData'] == true,
      isSuperTestTeam: map['isSuperTestTeam'] == true,
      isReusableSuperTestTeam:
          map['reusableSuperTestTeam'] == true ||
          map['isReusableSuperTestTeam'] == true ||
          map['isSuperTestTeam'] == true,
      testRunId: map['testRunId']?.toString(),
      createdAt: readTs(map['createdAt']),
      updatedAt: readTs(map['updatedAt']),
      submittedForReviewAt: readTs(map['submittedForReviewAt']),
      approvedAt: readTs(map['approvedAt']),
      approvedBy: map['approvedBy']?.toString(),
      rejectedAt: readTs(map['rejectedAt']),
      suspendedAt: readTs(map['suspendedAt']),
      suspensionReason: map['suspensionReason']?.toString(),
    );
  }

  Map<String, dynamic> toMap() => {
    'teamId': teamId,
    'teamName': teamName,
    if (teamLogoUrl != null) 'teamLogoUrl': teamLogoUrl,
    if (teamSummary != null) 'teamSummary': teamSummary,
    'ownerId': ownerId,
    if (teamLeaderId != null) 'teamLeaderId': teamLeaderId,
    if (ownerName != null) 'ownerName': ownerName,
    'status': status,
    if (city != null) 'city': city,
    'districts': districts,
    'memberIds': memberIds,
    'approvedMemberIds': approvedMemberIds,
    'leaderIds': leaderIds,
    'managerIds': managerIds,
    'serviceIds': serviceIds,
    'serviceNames': serviceNames,
    'categoryIds': categoryIds,
    'categoryNames': categoryNames,
    'capacity': capacity,
    'activeProjectCount': activeProjectCount,
    'completedProjectCount': completedProjectCount,
    'averageRating': averageRating,
    'documentsApproved': documentsApproved,
    'trainingCompleted': trainingCompleted,
    'isVerified': isVerified,
    'isActive': isActive,
    'isTestData': isTestData,
    'isSuperTestTeam': isSuperTestTeam,
    'reusableSuperTestTeam': isReusableSuperTestTeam,
    if (testRunId != null) 'testRunId': testRunId,
  };
}
