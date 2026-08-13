import 'package:cleanza/core/firestore/firestore_timestamp.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('firestoreTimestampToDate', () {
    test('parses Timestamp without dynamic toDate', () {
      final ts = Timestamp.fromMillisecondsSinceEpoch(1_700_000_000_000);
      expect(firestoreTimestampToDate(ts)?.millisecondsSinceEpoch, 1_700_000_000_000);
    });

    test('parses map seconds payload', () {
      final date = firestoreTimestampToDate({
        '_seconds': 1_700_000_000,
        '_nanoseconds': 0,
      });
      expect(date?.year, greaterThan(2020));
    });

    test('returns null for unknown payload', () {
      expect(firestoreTimestampToDate('not-a-date'), isNull);
    });
  });
}
