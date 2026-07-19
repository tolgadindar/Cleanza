import 'package:cloud_firestore/cloud_firestore.dart';

import '../core/teams/team_constants.dart';
import '../core/teams/team_leader_authority.dart';

class TeamMemberModel {
  const TeamMemberModel({
    required this.userId,
    required this.teamRole,
    required this.membershipStatus,
    this.displayName,
    this.profilePhotoUrl,
    this.emailSnapshot,
    this.phoneMasked,
    this.rosterRole = TeamRosterRole.activeMember,
    this.specialtyCategoryIds = const [],
    this.specialtyServiceIds = const [],
    this.specialtyTradeId,
    this.availabilityStatus = TeamMembershipAvailability.available,
    this.availableDistricts = const [],
    this.assignmentEligible = false,
    this.lastAvailabilityUpdate,
    this.qualificationStatus = 'pending',
    this.documentsApproved = false,
    this.trainingCompleted = false,
    this.canReceiveAssignments = true,
    this.canManageOffers = false,
    this.canManageMembers = false,
    this.canViewFinancials = false,
    this.invitedAt,
    this.joinedAt,
    this.approvedAt,
    this.leftAt,
    this.endedAt,
    this.createdAt,
    this.updatedAt,
  });

  final String userId;
  final String? displayName;
  final String? profilePhotoUrl;
  final String? emailSnapshot;
  final String? phoneMasked;
  final String teamRole;
  final String rosterRole;
  final String membershipStatus;
  final List<String> specialtyCategoryIds;
  final List<String> specialtyServiceIds;
  final String? specialtyTradeId;
  final String availabilityStatus;
  final List<String> availableDistricts;
  final bool assignmentEligible;
  final DateTime? lastAvailabilityUpdate;
  final String qualificationStatus;
  final bool documentsApproved;
  final bool trainingCompleted;
  final bool canReceiveAssignments;
  final bool canManageOffers;
  final bool canManageMembers;
  final bool canViewFinancials;
  final DateTime? invitedAt;
  final DateTime? joinedAt;
  final DateTime? approvedAt;
  final DateTime? leftAt;
  final DateTime? endedAt;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  bool get isActiveApproved =>
      membershipStatus == TeamMembershipStatus.active && documentsApproved;

  bool get isReserve => rosterRole == TeamRosterRole.reserveMember;

  bool get isOwnerOrManager =>
      TeamLeaderAuthority.membershipRoleIsLeaderAuthority(teamRole);

  bool get isTeamLeaderRole =>
      teamRole == TeamMemberRole.leader ||
      rosterRole == TeamRosterRole.leader ||
      TeamLeaderAuthority.membershipRoleIsLeaderAuthority(teamRole);

  factory TeamMemberModel.fromMap(Map<String, dynamic> map, {String? id}) {
    DateTime? readTs(dynamic v) {
      if (v is Timestamp) return v.toDate();
      if (v is DateTime) return v;
      return null;
    }

    List<String> readList(dynamic v) {
      if (v is! List) return const [];
      return v.map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
    }

    final role = map['teamRole']?.toString() ?? TeamMemberRole.member;
    final roster =
        map['rosterRole']?.toString() ??
        (role == TeamMemberRole.leader || role == TeamMemberRole.owner
            ? TeamRosterRole.leader
            : TeamRosterRole.activeMember);

    return TeamMemberModel(
      userId: id ?? map['userId']?.toString() ?? '',
      displayName: map['displayName']?.toString(),
      profilePhotoUrl: map['profilePhotoUrl']?.toString(),
      emailSnapshot: map['emailSnapshot']?.toString(),
      phoneMasked: map['phoneMasked']?.toString(),
      teamRole: role,
      rosterRole: roster,
      membershipStatus:
          map['membershipStatus']?.toString() ?? TeamMembershipStatus.pending,
      specialtyCategoryIds: readList(map['specialtyCategoryIds']),
      specialtyServiceIds: readList(map['specialtyServiceIds']),
      specialtyTradeId: map['specialtyTradeId']?.toString(),
      availabilityStatus:
          map['availabilityStatus']?.toString() ??
          TeamMembershipAvailability.available,
      availableDistricts: readList(map['availableDistricts']),
      assignmentEligible: map['assignmentEligible'] == true,
      lastAvailabilityUpdate: readTs(map['lastAvailabilityUpdate']),
      qualificationStatus: map['qualificationStatus']?.toString() ?? 'pending',
      documentsApproved: map['documentsApproved'] == true,
      trainingCompleted: map['trainingCompleted'] == true,
      canReceiveAssignments: map['canReceiveAssignments'] != false,
      canManageOffers: map['canManageOffers'] == true,
      canManageMembers: map['canManageMembers'] == true,
      canViewFinancials: map['canViewFinancials'] == true,
      invitedAt: readTs(map['invitedAt']),
      joinedAt: readTs(map['joinedAt']),
      approvedAt: readTs(map['approvedAt']),
      leftAt: readTs(map['leftAt']),
      endedAt: readTs(map['endedAt']),
      createdAt: readTs(map['createdAt']),
      updatedAt: readTs(map['updatedAt']),
    );
  }
}
