/// Category-specific required before/after evidence shots (Kanıt ve kalite
/// sistemi §11). Categories not listed here fall back to the generic
/// "any one photo or video is enough" requirement — see JobProofMediaCapture.
///
/// Must stay in sync with functions/src/marketplace/category_evidence_checklist.ts.
class CategoryEvidenceChecklist {
  CategoryEvidenceChecklist._();

  static const Map<String, List<String>> _before = {
    'Temizlik': ['Genel alan öncesi', 'Yoğun lekeler'],
    'Su Tesisatı': ['Sorun noktası', 'Eski parça'],
    'Elektrik': ['Eski bağlantı', 'Pano'],
    'Boya Badana': ['Eski yüzey', 'Nem ve kusurlar'],
  };

  static const Map<String, List<String>> _after = {
    'Temizlik': ['İş sonrası genel alan', 'Kritik bölgeler'],
    'Su Tesisatı': ['Yeni bağlantı', 'Sızdırmazlık kontrolü'],
    'Elektrik': ['Yeni bağlantı', 'Çalışma kontrolü'],
    'Boya Badana': ['Zemin koruma', 'Son yüzey'],
  };

  static List<String> before(String category) => _before[category.trim()] ?? const [];
  static List<String> after(String category) => _after[category.trim()] ?? const [];
}
