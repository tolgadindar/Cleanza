import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/models/user_model.dart';

void main() {
  UserModel buildUser({String? customerType}) => UserModel.fromMap({
    'uid': 'test-uid',
    'email': 'test@example.com',
    'userType': 'customer',
    'customerType': customerType,
  });

  group('UserModel.customerType', () {
    test('fromMap is null when the field is absent (existing/guest accounts)', () {
      final user = buildUser();
      expect(user.customerType, isNull);
    });

    test('fromMap reads a stored value', () {
      final user = buildUser(customerType: 'corporate');
      expect(user.customerType, 'corporate');
    });

    test('copyWith sets customerType without touching other fields', () {
      final original = buildUser();
      final updated = original.copyWith(customerType: 'individual');

      expect(updated.customerType, 'individual');
      expect(updated.uid, original.uid);
      expect(updated.email, original.email);
    });

    test('copyWith without customerType preserves the existing value', () {
      final original = buildUser(customerType: 'individual');
      final updated = original.copyWith(displayName: 'Yeni İsim');

      expect(updated.customerType, 'individual');
      expect(updated.displayName, 'Yeni İsim');
    });
  });
}
