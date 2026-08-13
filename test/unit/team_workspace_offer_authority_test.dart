import 'package:cleanza/core/super_test/super_test_persona.dart';
import 'package:cleanza/screens/teams/team_workspace_screen.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('only team leader can prepare team offers', () {
    expect(teamWorkspaceCanPrepareOffers(SuperTestPersona.teamLeader), isTrue);
    expect(teamWorkspaceCanPrepareOffers(SuperTestPersona.teamOwner), isTrue);
    expect(teamWorkspaceCanPrepareOffers(SuperTestPersona.teamMember), isFalse);
  });
}
