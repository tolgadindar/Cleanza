import 'package:cleanza/services/firestore_service.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:fake_cloud_firestore/fake_cloud_firestore.dart';
import 'package:flutter_test/flutter_test.dart';

/// "Cleanza Halletsin" (cleanzaManaged) jobs: hidden from every provider
/// open-job list, but visible to staff in the CRM live jobs stream, where they
/// are dispatched. Regression: the shared merge dropped them for staff too, so
/// managed jobs never appeared under CRM > İşler.
void main() {
  late List<QueryDocumentSnapshot<Map<String, dynamic>>> docs;

  setUp(() async {
    final db = FakeFirebaseFirestore();
    final jobs = db.collection('jobs');
    await jobs.doc('normal').set({
      'createdAt': Timestamp.fromMillisecondsSinceEpoch(1000),
    });
    await jobs.doc('managed').set({
      'cleanzaManaged': true,
      'createdAt': Timestamp.fromMillisecondsSinceEpoch(3000),
    });
    await jobs.doc('test').set({
      'isTestData': true,
      'createdAt': Timestamp.fromMillisecondsSinceEpoch(2000),
    });
    docs = (await jobs.get()).docs;
  });

  List<String> ids(List<QueryDocumentSnapshot<Map<String, dynamic>>> d) =>
      d.map((e) => e.id).toList();

  test('provider lists never include managed jobs', () {
    final merged = FirestoreService.mergeOpenJobDocs(
      docs,
      includeCleanzaManaged: false,
    );
    expect(ids(merged), ['normal']);
  });

  test('staff CRM stream includes managed jobs, newest first', () {
    final merged = FirestoreService.mergeOpenJobDocs(
      [...docs, ...docs],
      includeCleanzaManaged: true,
    );
    expect(ids(merged), ['managed', 'normal']);
  });

  test('test data is dropped on both paths', () {
    for (final include in [true, false]) {
      final merged = FirestoreService.mergeOpenJobDocs(
        docs,
        includeCleanzaManaged: include,
      );
      expect(ids(merged), isNot(contains('test')));
    }
  });
}
