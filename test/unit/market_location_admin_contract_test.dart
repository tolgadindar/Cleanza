import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('market locations collection is server-authoritative in rules', () {
    final rules = File('firestore.rules').readAsStringSync();
    expect(
      rules,
      contains(
        RegExp(
          r'match /market_locations/\{locationId\}\s*\{\s*allow read: if isSignedIn\(\);\s*allow create, update, delete: if false;',
          multiLine: true,
        ),
      ),
    );
  });

  test('crm section includes Lokasyon Yönetimi', () {
    final section = File('lib/screens/crm/crm_section.dart').readAsStringSync();
    expect(section, contains('marketLocations'));
    expect(section, contains('Lokasyon Yönetimi'));
  });

  test('permission guard exposes marketLocations section', () {
    final guard = File(
      'lib/core/crm/crm_permission_guard.dart',
    ).readAsStringSync();
    expect(guard, contains("'marketLocations'"));
    expect(guard, contains('market_locations.read'));
  });
}
