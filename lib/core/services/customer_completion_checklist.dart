/// Category-specific "what to check before confirming" tips shown to the
/// customer at the OTP completion moment (see CustomerJobActionsBar's OTP
/// dialog). Keyed by the same canonical serviceId as ServiceCatalog
/// (lib/core/services/service_catalog.dart) — resolve a job's category with
/// ServiceCatalog.resolveOrFallback(...) first, then look up its serviceId
/// here, so this content never drifts from the canonical category list.
///
/// Requested directly by the owner (2026-09-01): customers confirming a job
/// via OTP had no guidance on what to actually inspect first. This is
/// suggestion-only — it never gates or delays the OTP confirmation, and the
/// final decision to confirm stays entirely with the customer.
class CustomerCompletionChecklist {
  CustomerCompletionChecklist._();

  static const String _fallbackId = 'genel';

  static const Map<String, List<String>> _byServiceId = {
    'elektrik': [
      'Priz ve anahtarları deneyin, çalışıyor mu',
      'Yeni tesisat/panel varsa sigortalar düzgün çalışıyor mu',
      'Açıkta kablo ucu kalmamış mı',
    ],
    'su_tesisati': [
      'Musluk ve bağlantı noktalarında sızıntı var mı, kontrol edin',
      'Su basıncı normal mi',
      'Gider (lavabo/duş) düzgün akıyor mu',
    ],
    'kucuk_tamir': [
      'Onarılan parça (kapı/pencere/mobilya) düzgün çalışıyor mu',
      'Görünür hasar veya çizik kalmış mı',
      'Vida ve menteşeler sıkı mı',
    ],
    'tadilat': [
      'Yapılan işler keşifte konuşulanla uyumlu mu',
      'Duvar/zemin yüzeylerinde çatlak veya boşluk yok mu',
      'Alan temizlenmiş, moloz kalmamış mı',
    ],
    'banyo_tadilati': [
      'Fayans/derz düzgün mü, boşluk veya çatlak yok mu',
      'Batarya ve gider sızdırmıyor mu',
      'Duş/küvet suyu düzgün tahliye ediyor mu',
    ],
    'mutfak_tadilati': [
      'Dolap ve tezgah montajı sağlam, boşluk yok mu',
      'Evye ve batarya sızdırmıyor mu',
      'Ankastre cihaz bağlantıları çalışıyor mu',
    ],
    'boya_badana': [
      'Boya yüzeyi düzgün mü, akıntı veya leke var mı',
      'Renk, konuşulan/teklif edilenle aynı mı',
      'Priz ve anahtar çevreleri temiz boyanmış mı',
    ],
    'fayans_seramik': [
      'Derzler düzgün mü, boşluk veya kırık var mı',
      'Zemin/duvar terazisinde mi (eğiklik yok mu)',
      'Fayanslar sağlam yapışmış mı (boşluk sesi kontrol edin)',
    ],
    'temizlik': [
      'Talep ettiğiniz tüm alanlar temizlendi mi',
      'Cam ve yüzeylerde leke kalmış mı',
      'Çöp/atık toplanıp uzaklaştırılmış mı',
    ],
    'hali_yikama': [
      'Halı tamamen kurumuş mu',
      'Leke ve kir tamamen çıkmış mı',
      'Halının rengi/dokusu bozulmamış mı',
    ],
    'koltuk_yikama': [
      'Koltuk kumaşı tamamen kurumuş mu',
      'Leke izi kalmamış mı',
      'Kumaş dokusunda bozulma var mı',
    ],
    'yatak_yikama': [
      'Yatak tamamen kurumuş mu',
      'Leke temizlenmiş mi',
      'Rahatsız edici koku kalmamış mı',
    ],
    'perde_yikama': [
      'Perde kurumuş ve düzgün/ütülü mü',
      'Renk solması veya hasar var mı',
      'Perde doğru şekilde asılmış mı',
    ],
    'pest_control': [
      'Uygulama, belirtilen tüm alanlarda yapılmış mı',
      'Uygulama sonrası havalandırma/bekleme süresi size bildirildi mi',
      'Takip/garanti süresi bilgisi alındı mı',
    ],
    'periodic_maintenance': [
      'Bakım/kontrol raporu size teslim edildi mi',
      'Kontrol edilen sistem normal çalışıyor mu',
      'Bir sonraki bakım tarihi belirtildi mi',
    ],
    'klima': [
      'Klima soğutma/ısıtma yapıyor mu',
      'İç/dış ünite bağlantılarında sızıntı var mı',
      'Kombi/doğalgaz işiyse gaz kaçağı kontrolü yapıldığını teyit edin',
    ],
    'beyaz_esya': [
      'Cihaz normal çalışıyor mu',
      'Bağlantı noktalarında sızıntı veya gevşeklik var mı',
      'Arıza tekrar etmiyor mu',
    ],
    'montaj': [
      'Monte edilen ürün sabit mi, sallanmıyor mu',
      'Tüm vida ve aksesuarlar takılı mı',
      'Duvar/zeminde hasar oluşmuş mu',
    ],
    'peyzaj': [
      'İstenen alan(lar) düzenlenmiş mi',
      'Kesim/budama talep edildiği gibi mi',
      'Dal, çim ve atık kalıntısı temizlenmiş mi',
    ],
    'kirim_sokum': [
      'Söküm/yıkım istenen alan tamamen temizlenmiş mi',
      'Çevredeki yapı veya eşyalara hasar verilmiş mi',
      'Moloz güvenli şekilde toplanmış mı',
    ],
    'moloz_nakliye': [
      'Tüm moloz/atık alandan kaldırılmış mı',
      'Taşıma sırasında hasar oluşmuş mu',
      'Alan süpürülüp teslim edilmiş mi',
    ],
    'alci_siva': [
      'Sıva yüzeyi düz mü, çatlak veya boşluk var mı',
      'Köşe ve birleşim yerleri düzgün mü',
      'Boya için kuruma süresi size bildirildi mi',
    ],
    'su_yalitimi': [
      'Uygulama yapılan alanda görünür sızıntı kalmış mı',
      'Bekleme/kuruma süresi size bildirildi mi',
      'Kenar ve birleşim noktaları düzgün kapatılmış mı',
    ],
    'marangoz_dolap': [
      'Dolap/kapaklar düzgün açılıp kapanıyor mu',
      'Ölçüler alana tam oturuyor mu',
      'Yüzeyde çizik veya hasar var mı',
    ],
    'sap_zemin': [
      'Zemin terazisinde mi (eğim yok mu)',
      'Yüzeyde çatlak veya boşluk var mı',
      'Kuruma süresi ve sonraki adım size bildirildi mi',
    ],
    'cati_teras_izolasyon': [
      'Uygulama sonrası görünür sızıntı veya su birikimi var mı',
      'Yüzey düzgün ve boşluksuz mu',
      'Garanti/takip süresi bilgisi verildi mi',
    ],
    'cilingir': [
      'Kilit/anahtar düzgün çalışıyor mu',
      'Kapı veya kasa hasar görmüş mü',
      'Yedek anahtar teslim edildi mi',
    ],
    'su_aritma': [
      'Cihaz su akıtıyor ve sızıntı yok mu',
      'Filtre değişim tarihi size bildirildi mi',
      'Su akışı/basıncı normal mi',
    ],
    'demir_dograma': [
      'Kaynak ve birleşim noktaları sağlam mı',
      'Boya/kaplama düzgün mü',
      'Hareketli kısımlar (kapı/korkuluk vb.) düzgün çalışıyor mu',
    ],
    'sikayet_kontrol': [
      'Şikayete konu sorun giderildi mi',
      'Ek bir hasar oluşmuş mu',
      'Size bir açıklama veya rapor verildi mi',
    ],
    _fallbackId: [
      'Yapılan iş talep ettiğiniz şekilde tamamlanmış mı',
      'Görünür hasar veya eksik var mı',
      'Çalışma alanı temiz teslim edilmiş mi',
    ],
  };

  /// Returns the checklist for [serviceId], falling back to the generic
  /// "genel" list when the id is missing/unknown — never returns empty.
  static List<String> forServiceId(String? serviceId) {
    return _byServiceId[serviceId] ?? _byServiceId[_fallbackId]!;
  }
}
