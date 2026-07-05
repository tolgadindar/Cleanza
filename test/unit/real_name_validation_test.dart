import 'package:cleanza/core/users/public_display_name.dart';
import 'package:cleanza/core/users/real_name_validation.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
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
    });
  });
}
