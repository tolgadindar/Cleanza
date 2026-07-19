import 'package:cloud_firestore/cloud_firestore.dart';

import '../core/teams/team_constants.dart';

class TeamMembershipRequestModel {
  const TeamMembershipRequestModel({
    required this.requestId,
    required this.teamId,
    required this.providerId,
    required this.requestedRole,
    required this.status,
    this.teamName,
    this.providerName,
    this.specialtyTradeId,
    this.intro,
    this.experience,
    this.availabilityStatus,
    this.availableDistricts = const [],
    this.isTestData = false,
    this.testRunId,
    this.createdAt,
    this.updatedAt,
  });

  final String requestId;
  final String teamId;
  final String? teamName;
  final String providerId;
  final String? providerName;
  final String requestedRole;
  final String status;
  final String? specialtyTradeId;
  final String? intro;
  final String? experience;
  final String? availabilityStatus;
  final List<String> availableDistricts;
  final bool isTestData;
  final String? testRunId;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  factory TeamMembershipRequestModel.fromMap(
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

    return TeamMembershipRequestModel(
      requestId: id ?? map['requestId']?.toString() ?? '',
      teamId: map['teamId']?.toString() ?? '',
      teamName: map['teamName']?.toString(),
      providerId: map['providerId']?.toString() ?? '',
      providerName: map['providerName']?.toString(),
      requestedRole:
          map['requestedRole']?.toString() ?? TeamRosterRole.activeMember,
      status: map['status']?.toString() ?? 'pending',
      specialtyTradeId: map['specialtyTradeId']?.toString(),
      intro: map['intro']?.toString(),
      experience: map['experience']?.toString(),
      availabilityStatus: map['availabilityStatus']?.toString(),
      availableDistricts: readList(map['availableDistricts']),
      isTestData: map['isTestData'] == true,
      testRunId: map['testRunId']?.toString(),
      createdAt: readTs(map['createdAt']),
      updatedAt: readTs(map['updatedAt']),
    );
  }
}
