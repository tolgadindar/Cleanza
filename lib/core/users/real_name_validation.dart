/// Turkish-friendly real first/last name validation for customer and provider profiles.
class RealNameValidation {
  RealNameValidation._();

  static final _letterPattern = RegExp(
    r"^[A-Za-zÇçĞğİıÖöŞşÜü'\- ]+$",
  );

  static final _gibberishPattern = RegExp(
    r'^(?:([a-zA-ZçğıöşüÇĞİÖŞÜ])\1{2,}|(?:[bcdfghjklmnpqrstvwxyzBCDFGHJKLMNPQRSTVWXYZ]{4,}))$',
  );

  static const _commonTurkishNames = {
    'ahmet', 'mehmet', 'mustafa', 'ali', 'huseyin', 'ibrahim', 'ismail', 'osman',
    'yusuf', 'murat', 'emre', 'can', 'burak', 'serkan', 'onur', 'tolga', 'deniz',
    'ayse', 'fatma', 'emine', 'hatice', 'zeynep', 'elif', 'merve', 'seda', 'busra',
    'esra', 'gul', 'nur', 'selin', 'derya', 'pinar', 'ece', 'yasemin', 'hande',
  };

  static String? validateFirstName(String? value) {
    final trimmed = value?.trim() ?? '';
    if (trimmed.isEmpty) return 'Ad zorunludur.';
    return _validateNamePart(trimmed, fieldLabel: 'Ad');
  }

  static String? validateLastName(String? value) {
    final trimmed = value?.trim() ?? '';
    if (trimmed.isEmpty) return 'Soyad zorunludur.';
    return _validateNamePart(trimmed, fieldLabel: 'Soyad');
  }

  static String? validateProfileName(String? firstName, String? lastName) {
    return validateProfileNames(firstName: firstName, lastName: lastName);
  }

  static String? validateProfileNames({
    required String? firstName,
    required String? lastName,
  }) {
    final firstError = validateFirstName(firstName);
    if (firstError != null) return firstError;

    final lastError = validateLastName(lastName);
    if (lastError != null) return lastError;

    final first = _normalize(firstName!);
    final last = _normalize(lastName!);
    if (first == last) {
      return 'Ad ve soyad aynı olamaz.';
    }
    return null;
  }

  static bool isProfileComplete({
    String? firstName,
    String? lastName,
    bool? profileCompleted,
  }) {
    if (profileCompleted == true) return true;
    return validateProfileNames(firstName: firstName, lastName: lastName) == null;
  }

  static String? _validateNamePart(String value, {required String fieldLabel}) {
    if (value.length < 2) {
      return fieldLabel == 'Ad' ? 'Ad zorunludur.' : 'Soyad zorunludur.';
    }
    if (value.length > 40) {
      return 'Lütfen gerçek adınızı girin.';
    }
    if (!_letterPattern.hasMatch(value)) {
      return 'Ad ve soyad yalnızca harflerden oluşmalıdır.';
    }
    if (_looksLikeGibberish(value)) {
      return 'Lütfen gerçek adınızı girin.';
    }
    return null;
  }

  static bool _looksLikeGibberish(String value) {
    final normalized = _normalize(value);
    if (_gibberishPattern.hasMatch(normalized)) return true;
    if (_commonTurkishNames.contains(normalized)) return false;

    final vowels = normalized.replaceAll(
      RegExp(r'[^aeiouöüıAEIOUÖÜİ]'),
      '',
    );
    if (vowels.isEmpty && normalized.length >= 3) return true;

    if (normalized.length >= 6 && _consonantRatio(normalized) > 0.85) {
      return true;
    }
    return false;
  }

  static double _consonantRatio(String value) {
    final letters = value.replaceAll(RegExp(r'[^a-zA-ZçğıöşüÇĞİÖŞÜ]'), '');
    if (letters.isEmpty) return 1;
    final consonants = letters.replaceAll(
      RegExp(r'[aeiouöüıAEIOUÖÜİ]'),
      '',
    ).length;
    return consonants / letters.length;
  }

  static String _normalize(String value) {
    return value.trim().toLowerCase();
  }
}
