import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/guide/customer_category_intent_resolver.dart';

void main() {
  group('CustomerCategoryIntentResolver', () {
    test('musluk maps to Su Tesisatı', () {
      final result = CustomerCategoryIntentResolver.classify('Musluk akıtıyor');
      expect(result.primary?.intakeLabel, 'Su Tesisatı');
      expect(result.requiresManualPick, isFalse);
    });

    test('hamam böceği maps to İlaçlama / Haşere', () {
      final result = CustomerCategoryIntentResolver.classify(
        'Evde hamam böceği var',
      );
      expect(result.primary?.intakeLabel, 'İlaçlama / Haşere');
      expect(result.requiresManualPick, isFalse);
    });

    test('duvar boya maps to Boya/Badana', () {
      final result = CustomerCategoryIntentResolver.classify(
        'Duvarları boyatacağım',
      );
      expect(result.primary?.intakeLabel, 'Boya/Badana');
    });

    test('klima bakımı maps to Kombi ve Klima', () {
      final result = CustomerCategoryIntentResolver.classify('Klima bakımı');
      expect(result.primary?.intakeLabel, 'Kombi ve Klima');
    });

    test('ambiguous text requires manual pick', () {
      final result = CustomerCategoryIntentResolver.classify('yardım');
      expect(result.requiresManualPick, isTrue);
      expect(result.primary, isNull);
    });

    test('never defaults to Temizlik for unknown text', () {
      final result = CustomerCategoryIntentResolver.classify('xyz abc qwe');
      expect(result.primary?.intakeLabel, isNot('Temizlik'));
    });
  });
}
