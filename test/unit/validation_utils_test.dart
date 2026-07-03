import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/utils/validation_utils.dart';

void main() {
  group('ValidationUtils Tests', () {
    
    group('validateEmail', () {
      test('should return error if email is null or empty', () {
        expect(ValidationUtils.validateEmail(null), 'E-posta adresi gerekli.');
        expect(ValidationUtils.validateEmail(''), 'E-posta adresi gerekli.');
      });

      test('should return error if email format is invalid', () {
        expect(ValidationUtils.validateEmail('invalid-email'), 'Geçerli bir e-posta adresi girin.');
        expect(ValidationUtils.validateEmail('user@com'), 'Geçerli bir e-posta adresi girin.');
        expect(ValidationUtils.validateEmail('@example.com'), 'Geçerli bir e-posta adresi girin.');
      });

      test('should return null if email is valid', () {
        expect(ValidationUtils.validateEmail('user@example.com'), null);
        expect(ValidationUtils.validateEmail('first.last@domain.co.uk'), null);
      });
    });

    group('validatePassword', () {
      test('should return error if password is null or empty', () {
        expect(ValidationUtils.validatePassword(null), 'Şifre gerekli.');
        expect(ValidationUtils.validatePassword(''), 'Şifre gerekli.');
      });

      test('should return error if password is too short', () {
        expect(ValidationUtils.validatePassword('12345'), 'Şifre en az 6 karakter olmalıdır.');
      });

      test('should return null if password is valid', () {
        expect(ValidationUtils.validatePassword('123456'), null);
        expect(ValidationUtils.validatePassword('password123'), null);
      });
    });

    group('validateConfirmPassword', () {
      test('should return error if confirm password is null or empty', () {
        expect(ValidationUtils.validateConfirmPassword(null, 'password'), 'Şifre doğrulama gerekli.');
        expect(ValidationUtils.validateConfirmPassword('', 'password'), 'Şifre doğrulama gerekli.');
      });

      test('should return error if passwords do not match', () {
        expect(ValidationUtils.validateConfirmPassword('mismatch', 'password'), 'Şifreler uyuşmuyor.');
      });

      test('should return null if passwords match', () {
        expect(ValidationUtils.validateConfirmPassword('password', 'password'), null);
      });
    });

    group('validateName', () {
      test('should return error if name is null or empty', () {
        expect(ValidationUtils.validateName(null), 'İsim soyisim gerekli.');
        expect(ValidationUtils.validateName(''), 'İsim soyisim gerekli.');
      });

      test('should return error if only one name is provided', () {
        expect(ValidationUtils.validateName('Ali'), 'Lütfen tam isminizi girin.');
        expect(ValidationUtils.validateName(' Ali '), 'Lütfen tam isminizi girin.');
      });

      test('should return null if full name is provided', () {
        expect(ValidationUtils.validateName('Ali Yılmaz'), null);
        expect(ValidationUtils.validateName('Ayşe Fatma Demir'), null);
      });
    });

    group('validatePhone', () {
      test('should return error if phone is null or empty', () {
        expect(ValidationUtils.validatePhone(null), 'Telefon numarası zorunludur.');
        expect(ValidationUtils.validatePhone(''), 'Telefon numarası zorunludur.');
      });

      test('should return error for invalid phone', () {
        expect(ValidationUtils.validatePhone('123'), 'Geçerli bir telefon numarası gir.');
        expect(ValidationUtils.validatePhone('05555555555'), 'Geçerli bir telefon numarası gir.');
      });

      test('should return null if phone is valid', () {
        expect(ValidationUtils.validatePhone('05441995035'), null);
        expect(ValidationUtils.validatePhone('+905441995035'), null);
      });
    });
  });
}
