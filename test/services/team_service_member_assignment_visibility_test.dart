import 'package:cleanza/services/team_service.dart';
import 'package:fake_cloud_firestore/fake_cloud_firestore.dart';
import 'package:flutter_test/flutter_test.dart';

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

      final service = TeamService(firestore: firestore);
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
