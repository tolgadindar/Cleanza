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
    if (value == null || value.trim().isEmpty) {
      return 'İsim soyisim gerekli.';
    }
    final parts = value.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.length < 2) {
      return 'Lütfen tam isminizi girin.';
    }
    return RealNameValidation.validateProfileNames(
      firstName: parts.first,
      lastName: parts.last,
    );
  }

  static String? validatePhone(String? value) {
    return TrustValidation.validateTurkishPhone(value);
  }
}
