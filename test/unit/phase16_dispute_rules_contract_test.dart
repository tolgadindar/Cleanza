import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  final rules = File('firestore.rules').readAsStringSync();
  final indexes = File('firestore.indexes.json').readAsStringSync();

  test('dispute collections are server-authoritative', () {
    expect(rules.contains('match /dispute_cases/{disputeId}'), isTrue);
    expect(rules.contains('match /dispute_decisions/{decisionId}'), isTrue);
    expect(rules.contains('match /compensation_records/{recordId}'), isTrue);
    expect(rules.contains('allow create, update, delete: if false'), isTrue);
  });

  test('release holds are staff-only readable', () {
    expect(rules.contains('match /provider_release_holds/{holdId}'), isTrue);
    expect(rules.contains("staffHasPermission('release_hold.manage')"), isTrue);
  });

  test('dispute indexes cover queue queries', () {
    expect(indexes.contains('dispute_cases'), isTrue);
    expect(indexes.contains('provider_release_holds'), isTrue);
  });
}
