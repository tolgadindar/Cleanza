import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/crm/ai_assistance_data.dart';
import 'package:cleanza/core/crm/staff_permission_catalog.dart';

void main() {
  late String rules;
  late String indexes;

  setUpAll(() {
    rules = File('firestore.rules').readAsStringSync();
    indexes = File('firestore.indexes.json').readAsStringSync();
  });

  test('phase18 AI collections are server-write only', () {
    for (final collection in [
      'ai_conversations',
      'ai_assistance_runs',
      'ai_moderation_events',
      'ai_risk_events',
      'ai_feedback',
      'ai_prompt_versions',
      'pilot_readiness_checks',
    ]) {
      expect(rules, contains('match /$collection/{'));
      expect(
        rules,
        contains(
          RegExp(
            'match /$collection/\\{[^}]+\\}\\s*\\{[^}]*allow create, update, delete: if false;',
            multiLine: true,
            dotAll: true,
          ),
        ),
      );
    }
  });

  test('phase18 staff permission catalog includes AI and pilot scopes', () {
    for (final scope in [
      'ai.customer_assistant.use',
      'ai.copilot.use',
      'pilot_readiness.read',
      'pilot_launch.approve',
      'pilot_monitoring.read',
    ]) {
      expect(StaffPermissionCatalog.scopes, contains(scope));
    }
  });

  test('customer AI projection blocks sensitive keys', () {
    expect(
      containsProhibitedAiProjection({
        'draft': {'category': 'Temizlik'},
      }),
      isFalse,
    );
    expect(containsProhibitedAiProjection({'phone': '05551234567'}), isTrue);
    expect(containsProhibitedAiProjection({'internalNotes': 'secret'}), isTrue);
  });

  test('customer AI fallback copy is Turkish', () {
    expect(kCustomerAiFallbackTr, contains('standart form'));
  });

  test('pilot readiness indexes exist', () {
    expect(indexes, contains('"collectionGroup": "pilot_readiness_checks"'));
    expect(indexes, contains('"collectionGroup": "ai_assistance_runs"'));
  });

  test('pilot launch permission scope is distinct from auto activation', () {
    expect(StaffPermissionCatalog.scopes, contains('pilot_launch.approve'));
    expect(
      StaffPermissionCatalog.permissionLabels['pilot_launch.approve'],
      isNotEmpty,
    );
  });
}
