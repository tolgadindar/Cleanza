import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  final rules = File('firestore.rules').readAsStringSync();
  final indexes = File('firestore.indexes.json').readAsStringSync();

  test('trust and academy collections are server-authoritative', () {
    expect(rules, contains('match /provider_trust_profiles/{providerId}'));
    expect(rules, contains('match /provider_trust_events/{eventId}'));
    expect(rules, contains('match /academy_assessment_keys/{courseId}'));
    expect(rules, contains('allow create, update, delete: if false'));
  });

  test('assessment keys are never client readable', () {
    expect(rules, contains('match /academy_assessment_keys/{courseId}'));
    expect(rules, contains('allow read, write: if false'));
  });

  test('trust indexes cover provider event queries', () {
    expect(indexes, contains('"collectionGroup": "provider_trust_events"'));
    expect(indexes, contains('"fieldPath": "occurredAt"'));
  });
}
