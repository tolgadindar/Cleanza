import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/crm/admin_control_center_data.dart';

void main() {
  test('parses a separated sandbox command-center snapshot', () {
    final snapshot = AdminControlCenterSnapshot.fromMap({
      'environment': 'sandbox',
      'generatedAt': '2026-07-22T10:00:00.000Z',
      'counts': {
        'customers': 2,
        'providers': {'approved': 3},
      },
    });
    expect(snapshot.isSandbox, isTrue);
    expect(snapshot.count('customers'), 2);
    expect(snapshot.count('providers', 'approved'), 3);
  });

  test('rejects a mixed or unknown environment', () {
    expect(
      () => AdminControlCenterSnapshot.fromMap({
        'environment': 'mixed',
        'counts': <String, dynamic>{},
      }),
      throwsFormatException,
    );
  });

  test('detects private finance leakage recursively', () {
    expect(containsAdminPrivateField({'iban': 'masked-or-not'}), isTrue);
    expect(
      containsAdminPrivateField({
        'provider': {'status': 'approved'},
      }),
      isFalse,
    );
  });
}
