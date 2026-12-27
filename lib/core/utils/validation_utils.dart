import '../users/real_name_validation.dart';
import '../trust/trust_validation.dart';

class ValidationUtils {
  static String? validateEmail(String? value) {
    if (value == null || value.isEmpty) {
      return 'E-posta adresi gerekli.';
    }
    final emailRegex = RegExp(r'^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$');
    if (!emailRegex.hasMatch(value)) {
      return 'Geçerli bir e-posta adresi girin.';
    }
    return null;
  }

  static String? validatePassword(String? value) {
    if (value == null || value.isEmpty) {
      return 'Şifre gerekli.';
    }
    if (value.length < 6) {
      return 'Şifre en az 6 karakter olmalıdır.';
    }
    return null;
  }
  
  static String? validateConfirmPassword(String? value, String password) {
    if (value == null || value.isEmpty) {
      return 'Şifre doğrulama gerekli.';
    }
    if (value != password) {
      return 'Şifreler uyuşmuyor.';
    }
    return null;
  }

  static String? validateName(String? value) {
    final name = value?.trim() ?? '';
    if (name.isEmpty) return 'İsim soyisim gerekli.';
    if (!name.contains(RegExp(r'\s'))) return 'Lütfen tam isminizi girin.';
    return RealNameValidation.validateFullName(name);
  }

  static String? validatePhone(String? value) {
    return TrustValidation.validateTurkishPhone(value);
  }
}
