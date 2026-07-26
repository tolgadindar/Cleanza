import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  late String rules;
  late String indexes;

  setUpAll(() {
    rules = File('firestore.rules').readAsStringSync();
    indexes = File('firestore.indexes.json').readAsStringSync();
  });

  test('private finance remains unavailable to every client role', () {
    expect(
      rules,
      contains(
        RegExp(
          r'match /providerFinancePrivate/\{providerId\}\s*\{\s*allow read, write: if false;',
          multiLine: true,
        ),
      ),
    );
  });

  test('phase13 audit records are immutable and admin-readable only', () {
    expect(
      rules,
      contains(
        RegExp(
          r'match /adminAuditEvents/\{logId\}\s*\{\s*allow read: if isStaffAdmin\(\);\s*allow create, update, delete: if false;',
          multiLine: true,
        ),
      ),
    );
  });

  test('payment and expense-voucher canonical writes remain server-only', () {
    expect(rules, contains('match /payments/{paymentId}'));
    expect(rules, contains('match /expenseVouchersPrivate/{voucherId}'));
    expect(
      rules,
      contains(
        RegExp(
          r'match /expenseVouchersPrivate/\{voucherId\}\s*\{\s*allow read, write: if false;',
          multiLine: true,
        ),
      ),
    );
  });

  test('emergency invitations and audit remain trusted-server writes', () {
    expect(
      rules,
      contains(
        RegExp(
          r'match /emergencyAdminInvitations/\{invitationId\}\s*\{\s*allow read: if isStaffAdmin\(\);\s*allow create, update, delete: if false;',
          multiLine: true,
        ),
      ),
    );
  });

  test('provider map indexes cover bounded operational filters', () {
    expect(indexes, contains('"collectionGroup": "users"'));
    for (final field in [
      'serviceCity',
      'serviceNeighborhoods',
      'serviceCategories',
      'availableNow',
      'canReceiveEmergencyJobs',
      'capacityRemaining',
    ]) {
      expect(indexes, contains('"fieldPath": "$field"'));
    }
  });

  test('staff collection blocks direct client permission writes', () {
    expect(
      rules,
      contains(
        RegExp(
          r'match /staff/\{staffId\}\s*\{[\s\S]*allow update: if false;',
          multiLine: true,
        ),
      ),
    );
  });

  test('crm cases tasks and activities are server-authoritative', () {
    expect(rules, contains("match /crm_cases/{caseId}"));
    expect(rules, contains("match /crm_case_activities/{activityId}"));
    expect(rules, contains("match /crm_tasks/{taskId}"));
    expect(rules, contains("staffHasPermission('cases.read')"));
    expect(rules, contains("allow create, update, delete: if false;"));
    expect(indexes, contains('"collectionGroup": "crm_cases"'));
    expect(indexes, contains('"collectionGroup": "crm_tasks"'));
  });
}
