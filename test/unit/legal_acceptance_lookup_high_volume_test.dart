import 'package:cleanza/core/legal/legal_acceptance_lookup.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:fake_cloud_firestore/fake_cloud_firestore.dart';
import 'package:flutter_test/flutter_test.dart';

/// Regression: a heavily-used test/Süper Test account accumulates hundreds
/// of accepted `legalAcceptances` docs (random hex IDs) over its lifetime.
/// `forUser()` caps its query at 250 docs — without an explicit order this
/// silently truncated by document ID (effectively random), so a
/// just-accepted document could be excluded and `LegalActionGate` would
/// loop forever re-showing the same "already accepted" contract. Ordering
/// by `acceptedAtServer` descending guarantees the newest acceptances —
/// the ones any live gate check actually needs — always survive the cap.
void main() {
  test(
    'a just-accepted document is still found once the user has 260 accepted acceptances',
    () async {
      final firestore = FakeFirebaseFirestore();
      const uid = 'heavy-test-user';

      final base = DateTime(2026, 1, 1);
      for (var i = 0; i < 260; i++) {
        await firestore.collection('legalAcceptances').add({
          'userId': uid,
          'acceptanceStatus': 'accepted',
          'documentType': 'filler_document_$i',
          'acceptedAtServer': Timestamp.fromDate(
            base.add(Duration(minutes: i)),
          ),
        });
      }

      // The newest acceptance — must still be visible despite the cap.
      await firestore.collection('legalAcceptances').add({
        'userId': uid,
        'acceptanceStatus': 'accepted',
        'documentType': 'kvkk_information_notice',
        'acceptedAtServer': Timestamp.fromDate(
          base.add(const Duration(minutes: 500)),
        ),
      });

      final snapshot = await LegalAcceptanceLookup.forUser(
        uid,
        authenticatedUserId: uid,
        firestore: firestore,
      );

      expect(
        snapshot.acceptedDocumentTypes,
        contains('kvkk_information_notice'),
      );
    },
  );
}
