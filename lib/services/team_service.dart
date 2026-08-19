import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../models/team_invitation_model.dart';
import '../models/team_member_model.dart';
import '../models/team_model.dart';
import '../models/team_project_model.dart';
import '../models/team_project_offer_model.dart';
import '../models/team_project_package_model.dart';
import '../core/teams/team_constants.dart';

final teamServiceProvider = Provider<TeamService>((ref) => TeamService());

/// Ekip CRUD / davet / teklif — Cloud Functions üzerinden.
class TeamService {
  TeamService({FirebaseFirestore? firestore, FirebaseFunctions? functions})
    : _db = firestore ?? FirebaseFirestore.instance,
      _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFirestore _db;
  final FirebaseFunctions _functions;

  Future<Map<String, dynamic>> _call(
    String name,
    Map<String, dynamic> data,
  ) async {
    debugPrint('TEAM_CF_CALL name=$name');
    final res = await _functions.httpsCallable(name).call(data);
    final raw = res.data;
    if (raw is Map) return Map<String, dynamic>.from(raw);
    return {'ok': true};
  }

  Future<Map<String, dynamic>> createTeam({
    required String teamName,
    required String summary,
    required String city,
    required List<String> districts,
    String? teamLogoUrl,
    String? province,
    String? recruitmentStatus,
  }) {
    return _call('createTeam', {
      'teamName': teamName,
      'teamSummary': summary,
      'city': city,
      'districts': districts,
      if (province != null) 'province': province,
      if (teamLogoUrl != null) 'teamLogoUrl': teamLogoUrl,
      if (recruitmentStatus != null) 'recruitmentStatus': recruitmentStatus,
    });
  }

  Future<Map<String, dynamic>> submitTeamForReview({required String teamId}) {
    return _call('submitTeamForReview', {'teamId': teamId});
  }

  Future<Map<String, dynamic>> inviteTeamMember({
    required String teamId,
    required String requestedRole,
    String? offeredRole,
    String? invitedEmail,
    String? invitedPhone,
    String? invitedUserId,
  }) {
    return _call('inviteTeamMember', {
      'teamId': teamId,
      'requestedRole': requestedRole,
      if (offeredRole != null) 'offeredRole': offeredRole,
      if (invitedEmail != null) 'invitedEmail': invitedEmail,
      if (invitedPhone != null) 'invitedPhone': invitedPhone,
      if (invitedUserId != null) 'invitedUserId': invitedUserId,
    });
  }

  Future<Map<String, dynamic>> listDiscoverableTeams({
    String? province,
    String? categoryId,
    int limit = 40,
  }) {
    return _call('listDiscoverableTeams', {
      if (province != null) 'province': province,
      if (categoryId != null) 'categoryId': categoryId,
      'limit': limit,
    });
  }

  Future<Map<String, dynamic>> getPublicTeamProfile({required String teamId}) {
    return _call('getPublicTeamProfile', {'teamId': teamId});
  }

  Future<Map<String, dynamic>> submitTeamMembershipRequest({
    required String teamId,
    required String requestedRole,
    String? intro,
    String? experience,
    String? specialtyTradeId,
    List<String>? availableDistricts,
  }) {
    return _call('submitTeamMembershipRequest', {
      'teamId': teamId,
      'requestedRole': requestedRole,
      if (intro != null) 'intro': intro,
      if (experience != null) 'experience': experience,
      if (specialtyTradeId != null) 'specialtyTradeId': specialtyTradeId,
      if (availableDistricts != null) 'availableDistricts': availableDistricts,
    });
  }

  Future<Map<String, dynamic>> resolveTeamMembershipRequest({
    required String requestId,
    required String decision,
  }) {
    return _call('resolveTeamMembershipRequest', {
      'requestId': requestId,
      'decision': decision,
    });
  }

  Future<Map<String, dynamic>> withdrawTeamMembershipRequest({
    required String requestId,
  }) {
    return _call('withdrawTeamMembershipRequest', {'requestId': requestId});
  }

  Future<Map<String, dynamic>> leaveTeam({required String teamId}) {
    return _call('leaveTeam', {'teamId': teamId});
  }

  Future<Map<String, dynamic>> removeTeamMember({
    required String teamId,
    required String memberId,
  }) {
    return _call('removeTeamMember', {'teamId': teamId, 'memberId': memberId});
  }

  Future<Map<String, dynamic>> updateMemberRosterRole({
    required String teamId,
    required String memberId,
    required String rosterRole,
  }) {
    return _call('updateMemberRosterRole', {
      'teamId': teamId,
      'memberId': memberId,
      'rosterRole': rosterRole,
    });
  }

  Future<Map<String, dynamic>> sendTeamChannelMessage({
    required String teamId,
    required String body,
    String? relatedRequestId,
    String? relatedAssignmentId,
  }) {
    return _call('sendTeamChannelMessage', {
      'teamId': teamId,
      'body': body,
      if (relatedRequestId != null) 'relatedRequestId': relatedRequestId,
      if (relatedAssignmentId != null)
        'relatedAssignmentId': relatedAssignmentId,
    });
  }

  Future<Map<String, dynamic>> countMyTeamMemberships() {
    return _call('countMyTeamMemberships', {});
  }

  Future<Map<String, dynamic>> respondTeamInvitation({
    required String invitationId,
    required bool accept,
  }) {
    return _call('respondTeamInvitation', {
      'invitationId': invitationId,
      'accept': accept,
    });
  }

  Future<Map<String, dynamic>> adminReviewTeam({
    required String teamId,
    required String action,
    String? reason,
  }) {
    return _call('adminReviewTeam', {
      'teamId': teamId,
      'action': action,
      if (reason != null) 'reason': reason,
    });
  }

  Future<Map<String, dynamic>> publishTeamProjectPackage({
    required String parentJobId,
  }) {
    return _call('publishTeamProjectPackage', {'parentJobId': parentJobId});
  }

  Future<Map<String, dynamic>> submitTeamProjectOffer({
    required String packageId,
    required String teamId,
    required double providerProjectPrice,
    required List<Map<String, dynamic>> tradeBreakdown,
    List<Map<String, dynamic>>? workPackageBreakdown,
    required int estimatedDurationDays,
    DateTime? proposedStartDate,
    bool materialIncluded = false,
    String? materialNotes,
    int guaranteeDays = 0,
    String? generalNote,
    List<Map<String, dynamic>>? milestones,
    List<Map<String, dynamic>>? candidateRoster,
  }) {
    final breakdown = workPackageBreakdown ?? tradeBreakdown;
    return _call('submitTeamProjectOffer', {
      'packageId': packageId,
      'teamId': teamId,
      'providerProjectPrice': providerProjectPrice,
      'tradeBreakdown': breakdown,
      'workPackageBreakdown': breakdown,
      'estimatedDurationDays': estimatedDurationDays,
      if (proposedStartDate != null)
        'proposedStartDate': proposedStartDate.toIso8601String(),
      'materialIncluded': materialIncluded,
      if (materialNotes != null) 'materialNotes': materialNotes,
      'guaranteeDays': guaranteeDays,
      if (generalNote != null) 'generalNote': generalNote,
      if (milestones != null) 'milestones': milestones,
      if (candidateRoster != null) 'candidateRoster': candidateRoster,
    });
  }

  Future<Map<String, dynamic>> acceptTeamProjectOffer({
    required String offerId,
  }) {
    return _call('acceptTeamProjectOffer', {'offerId': offerId});
  }

  Future<Map<String, dynamic>> ensureSuperTestTeam() {
    return _call('ensureSuperTestTeam', {});
  }

  Future<Map<String, dynamic>> repairActiveSuperTestPackageEligibility({
    String? packageId,
  }) {
    return _call('repairActiveSuperTestPackageEligibility', {
      if (packageId != null && packageId.isNotEmpty) 'packageId': packageId,
    });
  }

  Future<Map<String, dynamic>> evaluateTeamPackageEligibility({
    required String teamId,
    required String packageId,
  }) {
    return _call('evaluateTeamPackageEligibility', {
      'teamId': teamId,
      'packageId': packageId,
    });
  }

  Future<Map<String, dynamic>> markTeamProjectMockPayment({
    required String teamProjectId,
  }) {
    return _call('markTeamProjectMockPayment', {
      'teamProjectId': teamProjectId,
    });
  }

  Future<Map<String, dynamic>> assignTeamProjectMember({
    required String teamProjectId,
    required String milestoneId,
    required String memberId,
    String? workPackageId,
    String? categoryId,
    String? serviceId,
  }) {
    final wp = workPackageId?.trim() ?? '';
    return _call('assignTeamProjectMember', {
      'teamProjectId': teamProjectId,
      'milestoneId': milestoneId,
      'memberId': memberId,
      if (wp.isNotEmpty) 'workPackageId': wp,
      if (wp.isNotEmpty) 'workItemId': wp,
      if (categoryId != null) 'categoryId': categoryId,
      if (serviceId != null) 'serviceId': serviceId,
    });
  }

  Future<Map<String, dynamic>> updateTeamAssignmentFieldStatus({
    required String teamProjectId,
    required String assignmentId,
    required String action,
  }) {
    return _call('updateTeamAssignmentFieldStatus', {
      'teamProjectId': teamProjectId,
      'assignmentId': assignmentId,
      'action': action,
    });
  }

  Future<Map<String, dynamic>> createTeamProjectEvidence({
    required String teamProjectId,
    required String milestoneId,
    required String evidenceStage,
    String? assignmentId,
    bool isTestMedia = false,
    String? note,
  }) {
    return _call('createTeamProjectEvidence', {
      'teamProjectId': teamProjectId,
      'milestoneId': milestoneId,
      if (assignmentId != null) 'assignmentId': assignmentId,
      'evidenceStage': evidenceStage,
      'evidenceType': 'photo',
      'isTestMedia': isTestMedia,
      'isLiveCapture': !isTestMedia,
      if (note != null) 'note': note,
    });
  }

  Future<Map<String, dynamic>> leaderReviewTeamAssignment({
    required String teamProjectId,
    required String assignmentId,
    required bool approve,
    String? reason,
    bool customerVerbalApprovalConfirmed = false,
    Map<String, dynamic>? qualityChecklist,
    String? reviewNotes,
    bool isLeaderSelfReview = false,
  }) {
    return _call('leaderReviewTeamAssignment', {
      'teamProjectId': teamProjectId,
      'assignmentId': assignmentId,
      'approve': approve,
      if (reason != null) 'reason': reason,
      'customerVerbalApprovalConfirmed': customerVerbalApprovalConfirmed,
      if (qualityChecklist != null) 'qualityChecklist': qualityChecklist,
      if (reviewNotes != null) 'reviewNotes': reviewNotes,
      'isLeaderSelfReview': isLeaderSelfReview,
    });
  }

  Future<Map<String, dynamic>> customerApproveTeamMilestone({
    required String teamProjectId,
    required String milestoneId,
    required String otp,
  }) {
    return _call('customerApproveTeamMilestone', {
      'teamProjectId': teamProjectId,
      'milestoneId': milestoneId,
      'otp': otp,
    });
  }

  /// Requests a fresh SMS OTP for a milestone approval (real projects only).
  Future<Map<String, dynamic>> resendTeamMilestoneOtp({
    required String teamProjectId,
    required String milestoneId,
  }) {
    return _call('resendTeamMilestoneOtp', {
      'teamProjectId': teamProjectId,
      'milestoneId': milestoneId,
    });
  }

  Future<Map<String, dynamic>> createTeamProjectIssue({
    required String teamProjectId,
    required String description,
    String type = 'correction',
    String priority = 'normal',
    String? milestoneId,
  }) {
    return _call('createTeamProjectIssue', {
      'teamProjectId': teamProjectId,
      'description': description,
      'type': type,
      'priority': priority,
      if (milestoneId != null) 'milestoneId': milestoneId,
    });
  }

  Future<Map<String, dynamic>> finalizeTeamProject({
    required String teamProjectId,
  }) {
    return _call('finalizeTeamProject', {'teamProjectId': teamProjectId});
  }

  Future<Map<String, dynamic>> submitTeamProjectRating({
    required String teamProjectId,
    required double overall,
    String? writtenReview,
  }) {
    return _call('submitTeamProjectRating', {
      'teamProjectId': teamProjectId,
      'overall': overall,
      if (writtenReview != null) 'writtenReview': writtenReview,
    });
  }

  Future<Map<String, dynamic>> diagnoseTeamFlow({
    String? testRunId,
    String? parentJobId,
  }) {
    return _call('diagnoseTeamFlow', {
      if (testRunId != null) 'testRunId': testRunId,
      if (parentJobId != null) 'parentJobId': parentJobId,
    });
  }

  Stream<TeamProjectModel?> watchTeamProject(String teamProjectId) {
    final id = teamProjectId.trim();
    if (id.isEmpty) return Stream.value(null);
    return _db.collection('teamProjects').doc(id).snapshots().map((snap) {
      if (!snap.exists) return null;
      return TeamProjectModel.fromMap(snap.data()!, id: snap.id);
    });
  }

  /// Customer-facing team project lookup.
  ///
  /// Prefer [teamProjectId] (single-doc get — rules-safe). List queries must
  /// include `customerId == auth.uid`; `parentJobId`-only queries are
  /// permission-denied under Firestore rules.
  Stream<TeamProjectModel?> watchTeamProjectByParent(
    String parentJobId, {
    String? customerId,
    String? teamProjectId,
  }) {
    final byId = teamProjectId?.trim() ?? '';
    if (byId.isNotEmpty) {
      return watchTeamProject(byId);
    }

    final parent = parentJobId.trim();
    final cid = customerId?.trim() ?? '';
    if (parent.isEmpty || cid.isEmpty) {
      return Stream.value(null);
    }

    return _db
        .collection('teamProjects')
        .where('customerId', isEqualTo: cid)
        .where('parentJobId', isEqualTo: parent)
        .limit(1)
        .snapshots()
        .map((snap) {
          if (snap.docs.isEmpty) return null;
          final d = snap.docs.first;
          return TeamProjectModel.fromMap(d.data(), id: d.id);
        });
  }

  Stream<List<QueryDocumentSnapshot<Map<String, dynamic>>>>
  watchMilestoneAssignments({
    required String teamProjectId,
    required String milestoneId,
  }) {
    return _db
        .collection('teamProjects')
        .doc(teamProjectId)
        .collection('assignments')
        .where('milestoneId', isEqualTo: milestoneId)
        .snapshots()
        .map((snap) => snap.docs);
  }

  Stream<List<QueryDocumentSnapshot<Map<String, dynamic>>>>
  watchTeamProjectAssignments(String teamProjectId) {
    return _db
        .collection('teamProjects')
        .doc(teamProjectId)
        .collection('assignments')
        .snapshots()
        .map(
          (snap) => snap.docs.where((d) {
            final st = d.data()['assignmentStatus']?.toString() ?? '';
            return st != 'cancelled' && st != 'replaced' && st != 'rejected';
          }).toList(),
        );
  }

  /// Member-scoped assignments only (membership alone is not enough).
  Stream<List<QueryDocumentSnapshot<Map<String, dynamic>>>>
  watchMemberAssignments({
    required String teamProjectId,
    required String memberId,
  }) {
    return _db
        .collection('teamProjects')
        .doc(teamProjectId)
        .collection('assignments')
        .where('memberId', isEqualTo: memberId)
        .snapshots()
        .map(
          (snap) => snap.docs.where((d) {
            final st = d.data()['assignmentStatus']?.toString() ?? '';
            return st != 'cancelled' && st != 'replaced' && st != 'rejected';
          }).toList(),
        );
  }

  Stream<List<QueryDocumentSnapshot<Map<String, dynamic>>>>
  watchVisibleMilestoneAssignments({
    required String teamProjectId,
    required String milestoneId,
    required String viewerUid,
    required bool ownerFacing,
  }) {
    if (ownerFacing) {
      return watchMilestoneAssignments(
        teamProjectId: teamProjectId,
        milestoneId: milestoneId,
      );
    }
    return watchMemberAssignments(
      teamProjectId: teamProjectId,
      memberId: viewerUid,
    ).map((docs) {
      return docs
          .where((doc) => doc.data()['milestoneId']?.toString() == milestoneId)
          .toList();
    });
  }

  /// Evidence docs for an assignment (used by current-step resolver).
  Stream<List<QueryDocumentSnapshot<Map<String, dynamic>>>>
  watchAssignmentEvidence({
    required String teamProjectId,
    required String assignmentId,
  }) {
    return _db
        .collection('teamProjects')
        .doc(teamProjectId)
        .collection('evidence')
        .where('assignmentId', isEqualTo: assignmentId)
        .snapshots()
        .map((snap) => snap.docs);
  }

  static bool evidenceHasStage(
    List<QueryDocumentSnapshot<Map<String, dynamic>>> docs,
    String stage,
  ) {
    return docs.any(
      (d) => (d.data()['evidenceStage']?.toString() ?? '') == stage,
    );
  }

  /// Whether the given customer already rated this team project — the
  /// rating doc id is deterministic (`{teamProjectId}_{customerId}`), so a
  /// single-doc get avoids the server's `already-exists` round trip just to
  /// find out the form should be hidden.
  Stream<bool> watchTeamProjectRatingSubmitted(
    String teamProjectId,
    String customerId,
  ) {
    if (teamProjectId.trim().isEmpty || customerId.trim().isEmpty) {
      return Stream.value(false);
    }
    return _db
        .collection('teamProjectRatings')
        .doc('${teamProjectId}_$customerId')
        .snapshots()
        .map((snap) => snap.exists);
  }

  Stream<List<TeamMilestoneModel>> watchMilestones(String teamProjectId) {
    return _db
        .collection('teamProjects')
        .doc(teamProjectId)
        .collection('milestones')
        .orderBy('sequenceIndex')
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => TeamMilestoneModel.fromMap(d.data(), id: d.id))
              .toList(),
        );
  }

  Stream<List<TeamModel>> watchOwnedTeams(String uid) {
    return _db
        .collection('teams')
        .where('memberIds', arrayContains: uid)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => TeamModel.fromMap(d.data(), id: d.id))
              .toList(),
        );
  }

  Stream<TeamModel?> watchTeam(String teamId) {
    return _db.collection('teams').doc(teamId).snapshots().map((snap) {
      if (!snap.exists) return null;
      return TeamModel.fromMap(snap.data()!, id: snap.id);
    });
  }

  Stream<List<TeamMemberModel>> watchMembers(String teamId) {
    return _db
        .collection('teams')
        .doc(teamId)
        .collection('members')
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => TeamMemberModel.fromMap(d.data(), id: d.id))
              .toList(),
        );
  }

  Stream<List<TeamInvitationModel>> watchMyInvitations(String uid) {
    return _db
        .collection('teamInvitations')
        .where('invitedUserId', isEqualTo: uid)
        .where('status', isEqualTo: TeamInvitationStatus.pending)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => TeamInvitationModel.fromMap(d.data(), id: d.id))
              .toList(),
        );
  }

  Stream<List<TeamProjectPackageModel>> watchOpenPackages() {
    return _db
        .collection('teamProjectPackages')
        .where('status', isEqualTo: TeamPackageStatus.openForTeamOffers)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => TeamProjectPackageModel.fromMap(d.data(), id: d.id))
              .toList(),
        );
  }

  Future<TeamProjectPackageModel?> getPackage(String packageId) async {
    final id = packageId.trim();
    if (id.isEmpty) return null;
    final doc = await _db.collection('teamProjectPackages').doc(id).get();
    if (!doc.exists) return null;
    return TeamProjectPackageModel.fromMap(doc.data()!, id: doc.id);
  }

  Stream<List<TeamProjectOfferModel>> watchPackageOffers(String packageId) {
    return _db
        .collection('teamProjectOffers')
        .where('packageId', isEqualTo: packageId)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => TeamProjectOfferModel.fromMap(d.data(), id: d.id))
              .toList(),
        );
  }

  /// Canonical customer query under Firestore rules.
  ///
  /// Server filter must be `customerId == auth.uid` (packageId/projectId-only
  /// list queries are permission-denied). Package/project narrowing is client-side.
  Stream<List<TeamProjectOfferModel>> watchCustomerTeamOffers({
    required String projectId,
    required String packageId,
    String? customerId,
  }) {
    final pkg = packageId.trim();
    final cid = customerId?.trim() ?? '';
    if (cid.isEmpty || pkg.isEmpty) {
      return Stream.value(const <TeamProjectOfferModel>[]);
    }

    return _db
        .collection('teamProjectOffers')
        .where('customerId', isEqualTo: cid)
        .where('packageId', isEqualTo: pkg)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => TeamProjectOfferModel.fromMap(d.data(), id: d.id))
              .toList(),
        );
  }

  Future<Map<String, dynamic>> repairSubmittedTeamOfferCustomerVisibility({
    String? offerId,
    String? projectId,
    String? packageId,
    String? testRunId,
  }) {
    return _call('repairSubmittedTeamOfferCustomerVisibility', {
      if (offerId != null) 'offerId': offerId,
      if (projectId != null) 'projectId': projectId,
      if (packageId != null) 'packageId': packageId,
      if (testRunId != null) 'testRunId': testRunId,
    });
  }

  Stream<List<TeamProjectModel>> watchTeamProjectsForTeam(String teamId) {
    return _db
        .collection('teamProjects')
        .where('teamId', isEqualTo: teamId)
        .limit(50)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => TeamProjectModel.fromMap(d.data(), id: d.id))
              .toList(),
        );
  }

  Stream<List<TeamProjectOfferModel>> watchTeamOffers(String teamId) {
    return _db
        .collection('teamProjectOffers')
        .where('teamId', isEqualTo: teamId)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => TeamProjectOfferModel.fromMap(d.data(), id: d.id))
              .toList(),
        );
  }

  Stream<List<TeamModel>> watchAllTeamsForAdmin() {
    return _db
        .collection('teams')
        .orderBy('updatedAt', descending: true)
        .limit(200)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => TeamModel.fromMap(d.data(), id: d.id))
              .toList(),
        );
  }
}
