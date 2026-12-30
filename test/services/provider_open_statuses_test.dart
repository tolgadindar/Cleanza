import 'package:cleanza/core/marketplace/job_visibility_service.dart';
import 'package:cleanza/services/firestore_service.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('every status an usta may see as open is asked for', () {
    expect(
      FirestoreService.providerOpenFirestoreStatuses,
      containsAll(JobVisibilityService.openJobStatuses),
    );
    // Firestore allows 30 values in one whereIn.
    expect(FirestoreService.providerOpenFirestoreStatuses.length, lessThan(31));
  });

  test('a job given to another usta is told apart from a failed load', () {
    FirebaseException error(String code) =>
        FirebaseException(plugin: 'cloud_firestore', code: code);
    expect(
      FirestoreService.isJobClosedToViewer(error('permission-denied')),
      isTrue,
    );
    expect(FirestoreService.isJobClosedToViewer(error('unavailable')), isFalse);
    expect(FirestoreService.isJobClosedToViewer(StateError('x')), isFalse);
  });
}
