import '../locality/locality_service.dart';

class TrustValidation {
  TrustValidation._();

  /// Keyboard mashing: never part of a real address or description.
  static const _gibberishTokens = {
    'asdasd',
    'asdf',
    'fake',
    'xxx',
    'qwerty',
    'aaaa',
    'bbbb',
    'null',
    'undefined',
  };

  /// Words people type instead of an answer, but that are also real: "123
  /// Sokak", "No 123", "Örnek Sokak", "priz test edildi". They count as a
  /// placeholder only when nothing else is written.
  static const _fillerTokens = {
    'test',
    'deneme',
    'sample',
    'örnek',
    'gereksiz',
    'adres',
    'adresi',
    'açıklama',
  };

  static const _fakeDigitPatterns = [
    '0000000000',
    '1111111111',
    '2222222222',
    '3333333333',
    '4444444444',
    '5555555555',
    '6666666666',
    '7777777777',
    '8888888888',
    '9999999999',
    '1234567890',
    '0123456789',
  ];

  /// Returns E.164 (+905XXXXXXXXX) or null if invalid.
  static String? normalizeTurkishPhone(String? raw) {
    if (raw == null || raw.trim().isEmpty) return null;

    var digits = raw.replaceAll(RegExp(r'[^\d+]'), '');
    if (digits.startsWith('+')) {
      digits = digits.substring(1);
    }

    if (digits.startsWith('0')) {
      digits = '90${digits.substring(1)}';
    } else if (digits.startsWith('5') && digits.length == 10) {
      digits = '90$digits';
    } else if (digits.startsWith('90') && digits.length == 12) {
      // ok
    } else {
      return null;
    }

    if (!digits.startsWith('90') || digits.length != 12) return null;
    final mobile = digits.substring(2);
    if (!mobile.startsWith('5')) return null;
    if (_fakeDigitPatterns.contains(mobile)) return null;
    if (RegExp(r'^5(\d)\1{8}$').hasMatch(mobile)) return null;
    if (mobile == '5123456789' || mobile == '5987654321') return null;

    return '+$digits';
  }

  static String? validateTurkishPhone(String? raw) {
    if (raw == null || raw.trim().isEmpty) {
      return 'Telefon numarası zorunludur.';
    }
    if (normalizeTurkishPhone(raw) == null) {
      return 'Geçerli bir telefon numarası gir.';
    }
    return null;
  }

  static bool hasValidTurkishPhone(String? raw) =>
      normalizeTurkishPhone(raw) != null;

  static String? validateServiceAddress({
    required String? city,
    required String? district,
    required String? fullAddress,
    String? neighborhood,
  }) {
    final c = city?.trim() ?? '';
    final d = district?.trim() ?? '';
    final a = fullAddress?.trim() ?? '';

    if (c.isEmpty || c.length < 2) {
      return 'Lütfen il seçin.';
    }
    if (d.isEmpty || d.length < 2) {
      return 'Lütfen ilçe seçin.';
    }
    if (a.length < 10) {
      return 'Lütfen açık adres girin.';
    }
    // The place comes from our own list, where "Of" and "Örnek" are real.
    if (_looksLikePlaceholder(a) || _hasGibberish(c) || _hasGibberish(d)) {
      return 'Gerçek hizmet adresi zorunludur.';
    }
    if (neighborhood != null &&
        neighborhood.trim().isNotEmpty &&
        _hasGibberish(neighborhood)) {
      return 'Gerçek hizmet adresi zorunludur.';
    }
    return null;
  }

  static bool _hasGibberish(String value) => value
      .trim()
      .toLowerCase()
      .split(RegExp(r'\s+'))
      .any(_gibberishTokens.contains);

  static bool _looksLikePlaceholder(String value) {
    final lower = value.trim().toLowerCase();
    if (lower.length < 3) return true;
    if (_hasGibberish(lower)) return true;
    final words = lower.split(RegExp(r'\s+'));
    if (words.any(_fillerTokens.contains) &&
        words.every(
          (word) =>
              _fillerTokens.contains(word) || RegExp(r'^\d+$').hasMatch(word),
        )) {
      return true;
    }
    if (RegExp(r'^(.)\1{4,}$').hasMatch(lower.replaceAll(' ', ''))) return true;
    if (RegExp(r'^[0-9\s\.\-]+$').hasMatch(lower) && lower.length < 12)
      return true;
    return false;
  }

  static String? validateJobCategory(String? category) {
    final value = category?.trim() ?? '';
    if (value.length < 2) {
      return 'Kategori seçmeden iş talebi oluşturamazsın.';
    }
    if (_looksLikePlaceholder(value)) {
      return 'Gerçek hizmet bilgisi girmelisin.';
    }
    return null;
  }

  static String? validateJobDescription(String? description) {
    final value = description?.trim() ?? '';
    if (value.isEmpty || value.length < 30) {
      return 'İş açıklaması çok kısa veya geçersiz.';
    }
    if (_looksLikePlaceholder(value)) {
      return 'Gerçek hizmet bilgisi girmelisin.';
    }
    return null;
  }

  static String? validateServiceType(String? serviceType) {
    final value = serviceType?.trim() ?? '';
    if (value.length < 2) {
      return 'Hizmet türü seçmeden devam edemezsin.';
    }
    if (_looksLikePlaceholder(value)) {
      return 'Gerçek hizmet bilgisi girmelisin.';
    }
    return null;
  }

  /// Detailed intake validation before Firestore write.
  static String? validateDetailedJobCreatePayload({
    required String? customerId,
    required String? category,
    required String? serviceType,
    required String? city,
    required String? district,
    required String? fullAddress,
    required String? description,
    String? neighborhood,
    int? mediaCount,
  }) {
    if (customerId == null || customerId.trim().isEmpty) {
      return 'Oturum bilgisi alınamadı. Lütfen tekrar giriş yap.';
    }
    final categoryError = validateJobCategory(category);
    if (categoryError != null) return categoryError;
    final serviceTypeError = validateServiceType(serviceType);
    if (serviceTypeError != null) return serviceTypeError;

    final localityError = LocalityService.validate(
      city: city,
      district: district,
      neighborhood: neighborhood,
    );
    if (localityError != null) return localityError;

    final addressError = validateServiceAddress(
      city: city,
      district: district,
      fullAddress: fullAddress,
      neighborhood: neighborhood,
    );
    if (addressError != null) return addressError;

    final descriptionError = validateJobDescription(description);
    if (descriptionError != null) return descriptionError;

    if (mediaCount != null && mediaCount < 1) {
      return 'En az 1 fotoğraf veya video eklemelisin.';
    }

    return null;
  }

  /// Price-research-only validation (approximate location; no full address required).
  static String? validatePriceResearchPayload({
    required String? category,
    required String? serviceType,
    required String? city,
    required String? district,
    String? neighborhood,
    required String? description,
  }) {
    final categoryError = validateJobCategory(category);
    if (categoryError != null) return categoryError;
    final serviceTypeError = validateServiceType(serviceType);
    if (serviceTypeError != null) return serviceTypeError;

    final c = city?.trim() ?? '';
    final d = district?.trim() ?? '';
    if (c.length < 2) return 'Lütfen il seçin.';
    if (d.length < 2) return 'Lütfen ilçe seçin.';
    if (neighborhood != null &&
        neighborhood.trim().isNotEmpty &&
        neighborhood.trim().length < 2) {
      return 'Lütfen mahalle seçin.';
    }

    return validateJobDescription(description);
  }

  /// Strict pre-save validation for marketplace job documents.
  static String? validateJobCreatePayload({
    required String? customerId,
    required String? category,
    required String? city,
    required String? district,
    required String? fullAddress,
    required String? description,
  }) {
    if (customerId == null || customerId.trim().isEmpty) {
      return 'Oturum bilgisi alınamadı. Lütfen tekrar giriş yap.';
    }
    final categoryError = validateJobCategory(category);
    if (categoryError != null) return categoryError;

    final c = city?.trim() ?? '';
    final d = district?.trim() ?? '';
    if (c.length < 2 || d.length < 2) {
      return 'İl ve ilçe seçmeden iş talebi oluşturamazsın.';
    }

    final addressError = validateServiceAddress(
      city: c,
      district: d,
      fullAddress: fullAddress,
    );
    if (addressError != null) return addressError;

    return validateJobDescription(description);
  }

  static String? validateCustomerCanCreateJob({
    required String? email,
    required String? phoneNumber,
    required bool phoneVerified,
    required String? city,
    required String? district,
    required String? fullAddress,
    String? category,
    String? description,
    bool requirePhoneVerified = true,
  }) {
    if (email == null || email.trim().isEmpty) {
      return 'Bu işlem için müşteri hesabı gerekir.';
    }
    if (requirePhoneVerified) {
      final phoneError = validateTurkishPhone(phoneNumber);
      if (phoneError != null) return phoneError;
      if (!phoneVerified) {
        return 'Telefon doğrulaması zorunludur.';
      }
    }
    final categoryError = validateJobCategory(category);
    if (categoryError != null) return categoryError;
    final descriptionError = validateJobDescription(description);
    if (descriptionError != null) return descriptionError;
    return validateServiceAddress(
      city: city,
      district: district,
      fullAddress: fullAddress,
    );
  }

  static String? validateProviderCanBid({
    required String? phoneNumber,
    required bool phoneVerified,
    required bool isApprovedProvider,
  }) {
    final phoneError = validateTurkishPhone(phoneNumber);
    if (phoneError != null) return phoneError;
    if (!phoneVerified) {
      return 'Telefon doğrulaması zorunludur.';
    }
    if (!isApprovedProvider) {
      return 'Bu işlem için onaylı usta hesabı gerekir.';
    }
    return null;
  }
}
