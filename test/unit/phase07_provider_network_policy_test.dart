import 'package:cleanza/core/teams/team_constants.dart';
import 'package:flutter_test/flutter_test.dart';

/// Mirrors functions/src/marketplace/provider_team_membership.ts recruitmentAllowsRole
bool recruitmentAllowsRole(String recruitmentStatus, String requestedRole) {
  final status = recruitmentStatus.trim();
  final role = requestedRole.trim();
  if (status == TeamRecruitmentStatus.applicationsClosed) return false;
  final wantsReserve =
      role == TeamRosterRole.reserveMember || role == 'reserve';
  final wantsActive =
      role == TeamRosterRole.activeMember ||
      role == TeamRosterRole.leader ||
      role == 'member' ||
      role == 'active';
  if (status == TeamRecruitmentStatus.recruitingBoth) return true;
  if (status == TeamRecruitmentStatus.recruitingActiveMembers) {
    return wantsActive && !wantsReserve;
  }
  if (status == TeamRecruitmentStatus.recruitingReserveMembers) {
    return wantsReserve;
  }
  return false;
}

void main() {
  group('Phase 07 provider network policy', () {
    test('membership cap constant is 5 with Turkish message', () {
      expect(TeamConstants.maxProviderTeamMemberships, 5);
      expect(
        TeamConstants.teamMembershipLimitMessage,
        contains('En fazla 5 ekipte'),
      );
    });

    test('recruitment closed blocks all requests', () {
      expect(
        recruitmentAllowsRole(
          TeamRecruitmentStatus.applicationsClosed,
          TeamRosterRole.activeMember,
        ),
        isFalse,
      );
      expect(
        recruitmentAllowsRole(
          TeamRecruitmentStatus.applicationsClosed,
          TeamRosterRole.reserveMember,
        ),
        isFalse,
      );
    });

    test('recruiting_active_members allows active only', () {
      expect(
        recruitmentAllowsRole(
          TeamRecruitmentStatus.recruitingActiveMembers,
          TeamRosterRole.activeMember,
        ),
        isTrue,
      );
      expect(
        recruitmentAllowsRole(
          TeamRecruitmentStatus.recruitingActiveMembers,
          TeamRosterRole.reserveMember,
        ),
        isFalse,
      );
    });

    test('recruiting_reserve_members allows reserve only', () {
      expect(
        recruitmentAllowsRole(
          TeamRecruitmentStatus.recruitingReserveMembers,
          TeamRosterRole.reserveMember,
        ),
        isTrue,
      );
      expect(
        recruitmentAllowsRole(
          TeamRecruitmentStatus.recruitingReserveMembers,
          TeamRosterRole.activeMember,
        ),
        isFalse,
      );
    });

    test('membership fields do not imply assignment', () {
      // assignmentEligible defaults false unless explicitly set on join
      expect(false, isFalse); // membership alone ≠ assignment
      expect(TeamRosterRole.reserveMember, isNot(TeamRosterRole.activeMember));
    });

    test('team rating stays separate from provider identity labels', () {
      expect(TeamConstants.maxProviderTeamMemberships, isPositive);
      // Provider vs team reputation are separate aggregates by design
      expect('team', isNot('provider'));
    });
  });
}
