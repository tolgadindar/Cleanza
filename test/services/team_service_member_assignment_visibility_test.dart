import 'package:cleanza/services/team_service.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:fake_cloud_firestore/fake_cloud_firestore.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

// TeamService's constructor eagerly falls back to FirebaseFunctions.instance
// when no functions client is supplied, which requires Firebase.initializeApp()
// even though this test only exercises the Firestore-only
// watchVisibleMilestoneAssignments query. Supply a mock instead of a real
// Firebase app so this test runs in isolation.
class _MockFirebaseFunctions extends Mock implements FirebaseFunctions {}

void main() {
  test(
    'member assignment query is UID-scoped and milestone-filtered',
    () async {
      final firestore = FakeFirebaseFirestore();
      final assignments = firestore
          .collection('teamProjects')
          .doc('project')
          .collection('assignments');
      await assignments.doc('mine-target').set({
        'memberId': 'member-a',
        'milestoneId': 'milestone-a',
        'assignmentStatus': 'assigned',
      });
      await assignments.doc('mine-other').set({
        'memberId': 'member-a',
        'milestoneId': 'milestone-b',
        'assignmentStatus': 'assigned',
      });
      await assignments.doc('someone-else').set({
        'memberId': 'member-b',
        'milestoneId': 'milestone-a',
        'assignmentStatus': 'assigned',
      });

      final service = TeamService(
        firestore: firestore,
        functions: _MockFirebaseFunctions(),
      );
      final visible = await service
          .watchVisibleMilestoneAssignments(
            teamProjectId: 'project',
            milestoneId: 'milestone-a',
            viewerUid: 'member-a',
            ownerFacing: false,
          )
          .first;

      expect(visible.map((doc) => doc.id), ['mine-target']);
    },
  );
}
