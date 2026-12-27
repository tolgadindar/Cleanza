import 'dart:convert';
import 'dart:io';

import 'package:cleanza/core/users/public_display_name.dart';
import 'package:cleanza/core/users/real_name_validation.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('shared cases with the server (person_name.ts)', () {
    final cases =
        jsonDecode(File('test/fixtures/person_names.json').readAsStringSync())
            as Map<String, dynamic>;

    test('format', () {
      for (final pair in cases['format'] as List) {
        expect(RealNameValidation.format(pair[0] as String), pair[1]);
        expect(RealNameValidation.format(pair[1] as String), pair[1]);
      }
    });

    test('accepted, rejected and firm names', () {
      for (final name in cases['accepted'] as List) {
        expect(RealNameValidation.validateFullName(name), isNull, reason: name);
      }
      for (final name in cases['rejected'] as List) {
        expect(
          RealNameValidation.validateFullName(name),
          isNotNull,
          reason: name,
        );
      }
      for (final name in cases['business'] as List) {
        expect(RealNameValidation.tidy(name), name);
      }
    });
  });

  group('RealNameValidation', () {
    test('accepts valid Turkish names', () {
      expect(
        RealNameValidation.validateProfileNames(
          firstName: 'Tolga',
          lastName: 'Demir',
        ),
        isNull,
      );
    });

    test('rejects gibberish', () {
      expect(
        RealNameValidation.validateProfileNames(firstName: 'sjsjjsjs', lastName: 'dkksks'),
        'Lütfen gerçek adınızı girin.',
      );
    });

    test('rejects identical first and last name', () {
      expect(
        RealNameValidation.validateProfileNames(firstName: 'Mehmet', lastName: 'Mehmet'),
        'Ad ve soyad aynı olamaz.',
      );
    });
  });

  group('PublicDisplayName', () {
    test('builds abbreviated public name', () {
      expect(
        PublicDisplayName.build(firstName: 'Onur', lastName: 'Demir'),
        'Onur D.',
      );
      expect(
        PublicDisplayName.build(firstName: 'ibrahim can', lastName: 'ışık'),
        'İbrahim Can I.',
      );
    });
  });
}
