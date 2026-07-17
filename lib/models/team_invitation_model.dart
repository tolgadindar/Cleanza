import 'package:cloud_firestore/cloud_firestore.dart';

import '../core/teams/team_constants.dart';

class TeamInvitationModel {
  const TeamInvitationModel({
    required this.invitationId,
    required this.teamId,
    required this.invitedByUserId,
    required this.status,
    this.teamName,
    this.invitedByName,
    this.invitedUserId,
    this.invitedEmail,
    this.invitedPhoneMasked,
    this.requestedRole = TeamMemberRole.member,
    this.isTestData = false,
    this.createdAt,
    this.expiresAt,
    this.acceptedAt,
    this.rejectedAt,
    this.cancelledAt,
    this.updatedAt,
  });

  final String invitationId;
  final String teamId;
  final String? teamName;
  final String invitedByUserId;
  final String? invitedByName;
  final String? invitedUserId;
  final String? invitedEmail;
  final String? invitedPhoneMasked;
  final String requestedRole;
  final String status;
  final bool isTestData;
  final DateTime? createdAt;
  final DateTime? expiresAt;
  final DateTime? acceptedAt;
  final DateTime? rejectedAt;
  final DateTime? cancelledAt;
  final DateTime? updatedAt;

  bool get isPending => status == TeamInvitationStatus.pending;

  factory TeamInvitationModel.fromMap(Map<String, dynamic> map, {String? id}) {
    DateTime? readTs(dynamic v) {
      if (v is Timestamp) return v.toDate();
      if (v is DateTime) return v;
      return null;
    }

    return TeamInvitationModel(
      invitationId: id ?? map['invitationId']?.toString() ?? '',
      teamId: map['teamId']?.toString() ?? '',
      teamName: map['teamName']?.toString(),
      invitedByUserId: map['invitedByUserId']?.toString() ?? '',
      invitedByName: map['invitedByName']?.toString(),
      invitedUserId: map['invitedUserId']?.toString(),
      invitedEmail: map['invitedEmail']?.toString(),
      invitedPhoneMasked: map['invitedPhoneMasked']?.toString(),
      requestedRole: map['requestedRole']?.toString() ?? TeamMemberRole.member,
      status: map['status']?.toString() ?? TeamInvitationStatus.pending,
      isTestData: map['isTestData'] == true,
      createdAt: readTs(map['createdAt']),
      expiresAt: readTs(map['expiresAt']),
      acceptedAt: readTs(map['acceptedAt']),
      rejectedAt: readTs(map['rejectedAt']),
      cancelledAt: readTs(map['cancelledAt']),
      updatedAt: readTs(map['updatedAt']),
    );
  }
}
