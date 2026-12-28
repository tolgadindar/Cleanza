import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// `double.tryParse('1.500')` is 1.5: a typed price read that way sold a job
/// for 1,5 TL instead of 1500 TL. Typed amounts go through `parseTlAmount`.
void main() {
  test('no screen reads a typed TL amount with double.tryParse', () {
    // Not amounts: percentages and square metres.
    const notAmounts = ['rateController', 'discountController', '_sqmController'];
    // Screen that no route opens.
    const unused = ['create_request_screen.dart'];
    final read = RegExp(r'double\.(?:tryParse|parse)\(\s*([^;]*?\.text)\b', dotAll: true);
    final offenders = <String>[];
    for (final dir in ['lib/screens', 'lib/widgets', 'lib/features']) {
      for (final f in Directory(dir).listSync(recursive: true).whereType<File>()) {
        if (!f.path.endsWith('.dart') || unused.any(f.path.endsWith)) continue;
        for (final m in read.allMatches(f.readAsStringSync())) {
          if (notAmounts.any(m[1]!.contains)) continue;
          offenders.add('${f.path}: ${m[1]}');
        }
      }
    }
    expect(offenders, isEmpty);
  });
}
