import 'team_constants.dart';

/// Canonical team authority: exactly one [teamLeaderId] per active team.
class TeamLeaderAuthority {
  TeamLeaderAuthority._();

  /// Resolve the single operational leader from a team document map.
  ///
  /// Preference order:
  /// 1. Explicit [teamLeaderId] when non-empty
  /// 2. Sole entry in [leaderIds]
  /// 3. [ownerId] when present in [leaderIds] (multi-leader legacy)
  /// 4. First [leaderIds] entry
  /// 5. [ownerId] as last-resort legacy operational owner
  static String? resolveTeamLeaderId(Map<String, dynamic>? team) {
    if (team == null) return null;
    final explicit = team['teamLeaderId']?.toString().trim() ?? '';
    if (explicit.isNotEmpty) return explicit;

    final leaderIds = _stringList(team['leaderIds']);
    if (leaderIds.length == 1) return leaderIds.first;
    if (leaderIds.length > 1) {
      final ownerId = team['ownerId']?.toString().trim() ?? '';
      if (ownerId.isNotEmpty && leaderIds.contains(ownerId)) return ownerId;
      return leaderIds.first;
    }

    final ownerId = team['ownerId']?.toString().trim() ?? '';
    return ownerId.isEmpty ? null : ownerId;
  }

  /// True when [uid] is the canonical active team leader.
  static bool isTeamLeader(Map<String, dynamic>? team, String? uid) {
    final id = uid?.trim() ?? '';
    if (id.isEmpty) return false;
    return resolveTeamLeaderId(team) == id;
  }

  /// Membership role that grants leader-equivalent authority (legacy inclusive).
  static bool membershipRoleIsLeaderAuthority(String? teamRole) {
    switch ((teamRole ?? '').trim()) {
      case TeamMemberRole.leader:
      case TeamMemberRole.owner:
      case TeamMemberRole.manager:
        return true;
      default:
        return false;
    }
  }

  /// Normalize legacy multi-leader / missing fields into a patch for writes.
  /// Idempotent: returns empty map when already canonical.
  static Map<String, dynamic> normalizationPatch(Map<String, dynamic> team) {
    final resolved = resolveTeamLeaderId(team);
    if (resolved == null || resolved.isEmpty) {
      return const {};
    }
    final current = team['teamLeaderId']?.toString().trim() ?? '';
    final leaders = _stringList(team['leaderIds']);
    final needsLeaderId = current != resolved;
    final needsLeaderIds =
        leaders.length != 1 ||
        (leaders.isNotEmpty && leaders.first != resolved);
    if (!needsLeaderId && !needsLeaderIds) return const {};
    return {
      'teamLeaderId': resolved,
      'leaderIds': [resolved],
      // Stop writing operational manager authority lists.
      'managerIds': <String>[],
    };
  }

  /// Leadership transfer validation (caller must apply atomically).
  static void assertCanTransfer({
    required String currentLeaderId,
    required String newLeaderId,
    required Iterable<String> activeMemberIds,
  }) {
    final next = newLeaderId.trim();
    final current = currentLeaderId.trim();
    if (next.isEmpty) {
      throw StateError('Yeni ekip lideri gerekli');
    }
    if (next == current) {
      throw StateError('Lider zaten bu üye');
    }
    final members = activeMemberIds.map((e) => e.trim()).toSet();
    if (!members.contains(next)) {
      throw StateError('Yeni lider aktif ekip üyesi olmalıdır');
    }
  }

  static List<String> _stringList(dynamic raw) {
    if (raw is! List) return const [];
    return raw
        .map((e) => e.toString().trim())
        .where((e) => e.isNotEmpty)
        .toList();
  }
}

/// Payload validation for leader approve / correction (client + tests).
class LeaderReviewGate {
  LeaderReviewGate._();

  static const verbalApprovalTextTr =
      'Müşterinin çalışmayı yerinde gördüğünü ve sözlü onay verdiğini teyit ediyorum.';

  static String? approveBlockReason({
    required bool customerVerbalApprovalConfirmed,
    required bool hasBeforeEvidence,
    required bool hasAfterEvidence,
    required bool checklistComplete,
    required bool isLeader,
  }) {
    if (!isLeader) return 'Lider yetkisi gerekli';
    if (!hasBeforeEvidence || !hasAfterEvidence) {
      return 'İş öncesi ve sonrası kanıt gerekli';
    }
    if (!checklistComplete) return 'Zorunlu kalite kontrolleri tamamlanmalı';
    if (!customerVerbalApprovalConfirmed) {
      return 'Müşteri sözlü onayı teyidi zorunludur';
    }
    return null;
  }

  static String? correctionBlockReason({
    required String? reason,
    required bool isLeader,
  }) {
    if (!isLeader) return 'Lider yetkisi gerekli';
    if ((reason ?? '').trim().isEmpty) {
      return 'Düzeltme nedeni zorunludur';
    }
    return null;
  }
}
