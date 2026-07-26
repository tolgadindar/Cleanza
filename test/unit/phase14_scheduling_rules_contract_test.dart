import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  late String rules;
  late String indexes;

  setUpAll(() {
    rules = File('firestore.rules').readAsStringSync();
    indexes = File('firestore.indexes.json').readAsStringSync();
  });

  test('scheduling collections are server-authoritative', () {
    expect(rules, contains('match /provider_calendars/{providerId}'));
    expect(rules, contains('match /provider_schedule_blocks/{blockId}'));
    expect(rules, contains('match /job_scheduling/{jobId}'));
    expect(rules, contains('match /schedule_audit_events/{eventId}'));
    expect(rules, contains('allow create, update, delete: if false;'));
  });

  test('scheduling indexes cover provider and environment filters', () {
    expect(indexes, contains('"collectionGroup": "job_scheduling"'));
    expect(indexes, contains('"collectionGroup": "provider_schedule_blocks"'));
  });
}
