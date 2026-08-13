/// Kanonik şirket ve yayın öncesi hukuki profil.
///
/// Tek kaynak: [config/legal_company_config.json]
/// Bu dosyadaki değerler JSON ile senkron tutulmalıdır.
library;

class LegalCompanyConfig {
  LegalCompanyConfig._();

  static const String legalEntityTitle = 'TDİ BİLİŞİM TİCARET LİMİTED ŞİRKETİ';
  static const String companyType = 'LİMİTED ŞİRKET';
  static const String companyStatus = 'Aktif';
  static const String registrationDate = '23.01.2026';
  static const String mersisNumber = '0833125608400001';
  static const String tradeRegistryOffice = 'İZMİR TİCARET SİCİLİ MÜDÜRLÜĞÜ';
  static const String tradeRegistryNumber = '271163';
  static const String taxOffice = 'KONAK VERGİ DAİRESİ';
  static const String taxNumber = '8331256084';
  static const String registeredAddress =
      'AKDENİZ MAH. MİMAR KEMALETTİN CAD. T. ÜLKÜ ÇARŞISI NO: 107 İÇ KAPI NO: 303 KONAK / İZMİR';

  static const String legalEmail = 'info@cleanza.com.tr';
  static const String supportPhoneDisplay = '0850 303 12 35';
  static const String supportPhoneNormalized = '08503031235';

  static const String brandName = 'Cleanza';
  static const String brandAlt = 'Cleanza Company';
  static const String website = 'https://cleanza.com.tr';
  static const String appUrl = 'https://app.cleanza.com.tr';

  /// Tüm resmi yazışma ve destek iletişimi için tek adres.
  static String get supportEmail => legalEmail;

  /// KEP adresi.
  static const String? kepAddress = 'tdibilisim@hs01.kep.tr';

  /// ETBİS kaydı — şirket sahibi tarafından onaylandı (2026-08-06).
  static const bool etbisConfirmed = true;
  static const String? etbisReference = '2669147301';

  /// Hukuki metinlerde kullanılan kimlik özeti — değerler tek kaynaktan.
  static String get companyIdentityBlock =>
      '''
Ticaret unvanı: $legalEntityTitle
Şirket türü: $companyType — Durum: $companyStatus
Kuruluş / tescil tarihi: $registrationDate
MERSİS: $mersisNumber
Ticaret sicili: $tradeRegistryOffice — Sicil no: $tradeRegistryNumber
Vergi dairesi: $taxOffice — Vergi no: $taxNumber
Adres: $registeredAddress
Telefon: $supportPhoneDisplay
E-posta: $legalEmail''';

  /// Doğrulanmış şirket kimlik alanları — eksik liste.
  static List<String> missingVerifiedCompanyFields() {
    final missing = <String>[];
    if (legalEntityTitle.trim().isEmpty) missing.add('legalCompanyTitle');
    if (mersisNumber.trim().isEmpty) missing.add('mersisNumber');
    if (tradeRegistryOffice.trim().isEmpty) {
      missing.add('tradeRegistryOffice');
    }
    if (tradeRegistryNumber.trim().isEmpty) {
      missing.add('tradeRegistryNumber');
    }
    if (taxOffice.trim().isEmpty) missing.add('taxOffice');
    if (taxNumber.trim().isEmpty) missing.add('taxNumber');
    if (registeredAddress.trim().isEmpty) {
      missing.add('registeredAddress');
    }
    if (legalEmail.trim().isEmpty) missing.add('legalEmail');
    if (supportPhoneDisplay.trim().isEmpty) {
      missing.add('supportPhone');
    }
    if (supportPhoneNormalized.trim().isEmpty) {
      missing.add('supportPhoneNormalized');
    }
    return missing;
  }

  /// Yayın öncesi bekleyen zorunlu alanlar (doğrulanmış kimlik dışı).
  static List<String> missingPendingReleaseFields() {
    final missing = <String>[];
    if (kepAddress == null || kepAddress!.trim().isEmpty) {
      missing.add('kepAddress');
    }
    if (!etbisConfirmed) missing.add('etbisConfirmed');
    return missing;
  }

  /// Üretim ücretli ödeme / kamu yayını için eksik alanlar.
  static List<String> missingProductionFields() => [
    ...missingVerifiedCompanyFields(),
    ...missingPendingReleaseFields(),
  ];

  static bool get isVerifiedCompanyIdentityComplete =>
      missingVerifiedCompanyFields().isEmpty;

  static bool get isProductionLegalReady => missingProductionFields().isEmpty;
}
