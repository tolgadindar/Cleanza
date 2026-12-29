import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Company customers saw developer wording on these screens (26 Dec 2026):
/// flow step names, record ids and "Mock ödeme".
void main() {
  test('corporate screens show no developer wording or raw ids', () {
    final source = Directory('lib/screens/corporate')
        .listSync()
        .whereType<File>()
        .where((f) => f.path.endsWith('.dart'))
        .map((f) => f.readAsStringSync())
        .join('\n');
    for (final raw in [
      'Mock ödeme',
      'idempotent',
      'Akış:',
      r'oluşturuldu: $',
      r'${wp.categoryId}',
      ': m.userId',
    ]) {
      expect(source.contains(raw), isFalse, reason: raw);
    }
  });
}
