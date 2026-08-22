import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  late String rules;
  late String indexes;

  setUpAll(() {
    rules = File('firestore.rules').readAsStringSync();
    indexes = File('firestore.indexes.json').readAsStringSync();
  });

  test('legalAcceptances are owner-readable and server-write only', () {
    expect(rules, contains('function isLegalAcceptanceOwner'));
    expect(
      rules,
      contains(
        RegExp(
          r'match /legalAcceptances/\{acceptanceId\}\s*\{\s*allow read: if isLegalAcceptanceOwner\(resource\.data\);\s*allow create, update, delete: if false;',
          multiLine: true,
        ),
      ),
    );
  });

  test(
    'legalDocumentInstances are party-or-staff-readable and server-write only',
    () {
      expect(rules, contains('function isLegalDocumentParty'));
      expect(
        rules,
        contains(
          RegExp(
            r'match /legalDocumentInstances/\{instanceId\}[\s\S]*?allow get: if isLegalDocumentParty\(resource\.data\)\s*'
            r"\|\| \(isActiveStaff\(\) && staffHasPermission\('jobs\.read'\)\);"
            r'[\s\S]*?allow list: if request\.auth\.uid in resource\.data\.requiredPartyUserIds\s*'
            r"\|\| \(isActiveStaff\(\) && staffHasPermission\('jobs\.read'\)\);"
            r'\s*allow create, update, delete: if false;',
            multiLine: true,
          ),
        ),
      );
      expect(rules, contains('request.auth.uid in data.requiredPartyUserIds'));
    },
  );

  test('legalAcceptances customer lookup index exists', () {
    expect(indexes, contains('"collectionGroup": "legalAcceptances"'));
    expect(indexes, contains('"fieldPath": "acceptanceStatus"'));
  });
}
